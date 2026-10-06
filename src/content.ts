import {
  convertSubtree,
  getActiveConversionCount,
  isExcludedNode,
  revertAllConversions,
  type ConversionConfig,
} from "./content/dom";
import { buildMultiTokenCurrencyRegex } from "./content/parser";
import { detectSiteCurrency } from "./content/siteDetector";
import { ensureContentStyles, removeContentStyles } from "./content/styles";
import {
  mountCustomTooltip,
  unmountCustomTooltip,
  updateCustomTooltipTheme,
} from "./content/tooltip";
import {
  getTokensForCurrency,
  normalizeHostname,
} from "./shared/currencySymbols";
import { getSettings } from "./shared/storage";
import type {
  ExchangeRateResponse,
  PageStatusResponse,
  ThemePreference,
} from "./shared/types";

const DEBOUNCE_MS = 150;
const HYDRATION_RECHECK_MS = 1000;
const MAX_REDETECT_ATTEMPTS = 5;
const MUTATION_WINDOW_MS = 1000;
const MAX_MUTATIONS_PER_WINDOW = 5000;
const DEFAULT_FALLBACK_CURRENCY = "USD";

let activeObserver: MutationObserver | null = null;
let debounceTimer: number | null = null;
let hydrationTimer: number | null = null;
let windowResetTimer: number | null = null;
let mutationCountInWindow = 0;
let currentRunId = 0;
let lastObservedHref = window.location.href;
let canRedetectOnMutations = false;
let redetectAttempts = 0;
const pendingRoots = new Set<Node>();

const hostname = normalizeHostname(window.location.hostname);

let currentStatus: PageStatusResponse = {
  hostname,
  detectedCurrency: null,
  detectionReason: "Initializing",
  detectionSource: "fallback",
  effectiveCurrency: DEFAULT_FALLBACK_CURRENCY,
  isSiteExcluded: false,
  isOverridden: false,
  isSameAsTarget: false,
  convertedCount: 0,
};

function isExtensionContextValid(): boolean {
  try {
    return typeof chrome !== "undefined" && Boolean(chrome.runtime?.id);
  } catch {
    return false;
  }
}

function clearObserverAndTimers(): void {
  if (activeObserver) {
    activeObserver.disconnect();
    activeObserver = null;
  }
  if (debounceTimer !== null) {
    window.clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  if (hydrationTimer !== null) {
    window.clearTimeout(hydrationTimer);
    hydrationTimer = null;
  }
  if (windowResetTimer !== null) {
    window.clearInterval(windowResetTimer);
    windowResetTimer = null;
  }
  pendingRoots.clear();
  mutationCountInWindow = 0;
}

function stopExtension(): void {
  currentRunId += 1;
  clearObserverAndTimers();
  revertAllConversions();
  unmountCustomTooltip();
  removeContentStyles();
  currentStatus = {
    ...currentStatus,
    convertedCount: 0,
  };
}

function flushPendingMutations(config: ConversionConfig, runId: number): void {
  if (!isExtensionContextValid()) {
    clearObserverAndTimers();
    return;
  }
  if (runId !== currentRunId) return;

  if (window.location.href !== lastObservedHref) {
    lastObservedHref = window.location.href;
    void startExtension();
    return;
  }

  if (
    canRedetectOnMutations &&
    getActiveConversionCount() === 0 &&
    redetectAttempts < MAX_REDETECT_ATTEMPTS
  ) {
    redetectAttempts += 1;
    const redetected = detectSiteCurrency(
      document,
      new URL(window.location.href),
      DEFAULT_FALLBACK_CURRENCY,
    );
    if (
      redetected.source !== "fallback" &&
      redetected.currency !== currentStatus.effectiveCurrency
    ) {
      void startExtension();
      return;
    }
  }

  const roots = Array.from(pendingRoots);
  pendingRoots.clear();
  for (const root of roots) {
    if (!root.isConnected || isExcludedNode(root)) continue;
    convertSubtree(root, config);
  }
  currentStatus.convertedCount = getActiveConversionCount();
}

function setupMutationObserver(config: ConversionConfig, runId: number): void {
  if (!document.body) return;

  windowResetTimer = window.setInterval(() => {
    mutationCountInWindow = 0;
  }, MUTATION_WINDOW_MS);

  activeObserver = new MutationObserver((mutations) => {
    if (runId !== currentRunId) return;

    mutationCountInWindow += mutations.length;
    if (mutationCountInWindow > MAX_MUTATIONS_PER_WINDOW) {
      console.warn(
        "ExChangeIt: high DOM mutation volume detected; pausing observer for this page.",
      );
      clearObserverAndTimers();
      return;
    }

    for (const mutation of mutations) {
      if (mutation.type === "childList") {
        for (const added of Array.from(mutation.addedNodes)) {
          if (!isExcludedNode(added)) {
            pendingRoots.add(added);
          }
        }
      } else if (mutation.type === "characterData") {
        const target = mutation.target;
        if (!isExcludedNode(target)) {
          pendingRoots.add(target);
        }
      }
    }

    if (pendingRoots.size === 0 && window.location.href === lastObservedHref) {
      return;
    }

    if (debounceTimer !== null) {
      window.clearTimeout(debounceTimer);
    }
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      flushPendingMutations(config, runId);
    }, DEBOUNCE_MS);
  });

  activeObserver.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
  });
}

async function requestExchangeRate(
  from: string,
  to: string,
): Promise<ExchangeRateResponse> {
  return (await chrome.runtime.sendMessage({
    type: "GET_EXCHANGE_RATE",
    from,
    to,
  })) as ExchangeRateResponse;
}

async function startExtension(): Promise<void> {
  if (!isExtensionContextValid()) {
    clearObserverAndTimers();
    return;
  }
  const runId = ++currentRunId;
  lastObservedHref = window.location.href;
  redetectAttempts = 0;
  canRedetectOnMutations = false;
  clearObserverAndTimers();
  revertAllConversions();

  try {
    const settings = await getSettings();
    if (runId !== currentRunId) return;

    const detected = detectSiteCurrency(
      document,
      new URL(window.location.href),
      DEFAULT_FALLBACK_CURRENCY,
    );

    const manualConfig = hostname ? settings.siteConfigs[hostname] : undefined;
    const isSiteExcluded = Boolean(
      hostname && settings.excludedSites.includes(hostname),
    );
    const isOverridden = Boolean(manualConfig);

    canRedetectOnMutations =
      !isOverridden &&
      !isSiteExcluded &&
      (detected.source === "fallback" || !detected.highConfidence);

    const effectiveCurrency = manualConfig
      ? manualConfig.currency
      : detected.currency;

    const detectionSource = manualConfig ? "manual" : detected.source;

    const customPrefix = manualConfig?.prefix?.trim() ?? "";
    const detectionReason = manualConfig
      ? customPrefix
        ? `Manual (${manualConfig.currency}, prefix ${customPrefix}) for ${hostname}`
        : `Manual (${manualConfig.currency}) for ${hostname}`
      : detected.reason;

    const isSameAsTarget = effectiveCurrency === settings.targetCurrency;

    currentStatus = {
      hostname,
      detectedCurrency: detected.currency,
      detectionReason,
      detectionSource,
      effectiveCurrency,
      isSiteExcluded,
      isOverridden,
      isSameAsTarget,
      convertedCount: 0,
    };

    if (!settings.extensionEnabled || isSiteExcluded || isSameAsTarget) {
      unmountCustomTooltip();
      removeContentStyles();
      return;
    }

    const allowAmbiguousIso = isOverridden || detected.highConfidence;
    const matchTokens = customPrefix
      ? [customPrefix]
      : getTokensForCurrency(effectiveCurrency, allowAmbiguousIso);

    if (matchTokens.length === 0) return;

    const rateResponse = await requestExchangeRate(
      effectiveCurrency,
      settings.targetCurrency,
    );
    if (runId !== currentRunId) return;

    if (!rateResponse || !rateResponse.ok) {
      console.warn(
        "ExChangeIt: skipping conversion because exchange rate is unavailable.",
        rateResponse?.error,
      );
      return;
    }

    const config: ConversionConfig = {
      exchangeRate: rateResponse.rate,
      initialCurrency: effectiveCurrency,
      targetCurrency: settings.targetCurrency,
      displayMode: settings.displayMode,
      matchTokens,
      currencyRegex: buildMultiTokenCurrencyRegex(
        matchTokens,
        allowAmbiguousIso,
      ),
      splitElementPrices: settings.splitElementPrices,
      showHoverTooltip: settings.showHoverTooltip,
      customTooltip: settings.customTooltip,
    };

    ensureContentStyles();
    const shouldMountCustomTooltip =
      settings.customTooltip &&
      (settings.displayMode === "tooltip" || settings.showHoverTooltip);
    if (shouldMountCustomTooltip) {
      mountCustomTooltip(settings.theme);
    } else {
      unmountCustomTooltip();
    }
    if (document.body) {
      convertSubtree(document.body, config);
      currentStatus.convertedCount = getActiveConversionCount();
      setupMutationObserver(config, runId);

      if (canRedetectOnMutations && currentStatus.convertedCount === 0) {
        hydrationTimer = window.setTimeout(() => {
          hydrationTimer = null;
          if (!isExtensionContextValid()) {
            clearObserverAndTimers();
            return;
          }
          if (runId !== currentRunId || getActiveConversionCount() > 0) return;
          const redetected = detectSiteCurrency(
            document,
            new URL(window.location.href),
            DEFAULT_FALLBACK_CURRENCY,
          );
          if (
            redetected.source !== "fallback" &&
            redetected.currency !== currentStatus.effectiveCurrency
          ) {
            void startExtension();
          }
        }, HYDRATION_RECHECK_MS);
      }
    }
  } catch (error) {
    if (!isExtensionContextValid()) {
      clearObserverAndTimers();
      return;
    }
    console.error("ExChangeIt content script error:", error);
  }
}

void startExtension();

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  if (!isExtensionContextValid()) {
    clearObserverAndTimers();
    return false;
  }
  if (
    typeof message === "object" &&
    message !== null &&
    "type" in message &&
    (message as { type: unknown }).type === "GET_PAGE_STATUS"
  ) {
    sendResponse({
      ...currentStatus,
      convertedCount: getActiveConversionCount(),
    } satisfies PageStatusResponse);
    return false;
  }
  return false;
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (!isExtensionContextValid()) {
    clearObserverAndTimers();
    return;
  }
  if (area !== "sync") return;
  const relevantKeys = [
    "extensionEnabled",
    "targetCurrency",
    "displayMode",
    "splitElementPrices",
    "showHoverTooltip",
    "customTooltip",
    "siteConfigs",
    "excludedSites",
  ];
  const hasRelevantChange = relevantKeys.some((key) => key in changes);
  if (!hasRelevantChange) {
    if ("theme" in changes) {
      const nextTheme = changes.theme.newValue;
      if (
        nextTheme === "system" ||
        nextTheme === "light" ||
        nextTheme === "dark"
      ) {
        updateCustomTooltipTheme(nextTheme as ThemePreference);
      }
    }
    return;
  }

  if (changes.extensionEnabled?.newValue === false) {
    stopExtension();
  } else {
    void startExtension();
  }
});
