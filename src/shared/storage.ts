import { normalizeHostname } from "./currencySymbols";
import type {
  DisplayMode,
  ExtensionSettings,
  RatesCache,
  SiteManualConfig,
  ThemePreference,
} from "./types";

export const DEFAULT_SETTINGS: ExtensionSettings = {
  extensionEnabled: true,
  targetCurrency: "LKR",
  displayMode: "replace",
  theme: "system",
  splitElementPrices: true,
  showHoverTooltip: true,
  customTooltip: true,
  onboardingCompleted: false,
  siteConfigs: {},
  excludedSites: [],
};

const SETTINGS_KEYS: Array<keyof ExtensionSettings> = [
  "extensionEnabled",
  "targetCurrency",
  "displayMode",
  "theme",
  "splitElementPrices",
  "showHoverTooltip",
  "customTooltip",
  "onboardingCompleted",
  "siteConfigs",
  "excludedSites",
];

const MAX_SITE_CONFIGS = 50;
const MAX_EXCLUDED_SITES = 100;
const RATES_CACHE_KEY = "ratesCache";
const LOCAL_FALLBACK_SETTINGS_KEY = "exchangeit:settings";
const LOCAL_FALLBACK_RATES_KEY = "exchangeit:ratesCache";

export function hasChromeStorage(): boolean {
  return (
    typeof chrome !== "undefined" &&
    Boolean(chrome.storage?.sync) &&
    Boolean(chrome.storage?.local)
  );
}

function isValidTheme(value: unknown): value is ThemePreference {
  return value === "system" || value === "light" || value === "dark";
}

function isValidDisplayMode(value: unknown): value is DisplayMode {
  return value === "replace" || value === "tooltip";
}

function normalizeSiteConfigs(
  rawConfigs: unknown,
  legacyOverrides?: unknown,
): Record<string, SiteManualConfig> {
  const entries: Array<[string, SiteManualConfig]> = [];

  if (rawConfigs && typeof rawConfigs === "object" && !Array.isArray(rawConfigs)) {
    for (const [rawHost, rawConfig] of Object.entries(
      rawConfigs as Record<string, unknown>,
    )) {
      const host = normalizeHostname(rawHost);
      if (!host || !rawConfig || typeof rawConfig !== "object") continue;
      const record = rawConfig as Record<string, unknown>;
      const currency =
        typeof record.currency === "string"
          ? record.currency.trim().toUpperCase()
          : "";
      if (!/^[A-Z]{3}$/.test(currency)) continue;
      const prefix =
        typeof record.prefix === "string" && record.prefix
          ? record.prefix
          : undefined;
      entries.push([
        host,
        prefix !== undefined ? { currency, prefix } : { currency },
      ]);
    }
  } else if (
    legacyOverrides &&
    typeof legacyOverrides === "object" &&
    !Array.isArray(legacyOverrides)
  ) {
    for (const [rawHost, rawCode] of Object.entries(
      legacyOverrides as Record<string, unknown>,
    )) {
      const host = normalizeHostname(rawHost);
      const currency =
        typeof rawCode === "string" ? rawCode.trim().toUpperCase() : "";
      if (host && /^[A-Z]{3}$/.test(currency)) {
        entries.push([host, { currency }]);
      }
    }
  }

  return Object.fromEntries(entries.slice(-MAX_SITE_CONFIGS));
}

function normalizeExcludedSites(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const normalized = raw
    .filter((item): item is string => typeof item === "string")
    .map(normalizeHostname)
    .filter(Boolean);
  return Array.from(new Set(normalized)).slice(-MAX_EXCLUDED_SITES);
}

function normalizeSettings(raw: Record<string, unknown>): ExtensionSettings {
  return {
    extensionEnabled:
      typeof raw.extensionEnabled === "boolean"
        ? raw.extensionEnabled
        : DEFAULT_SETTINGS.extensionEnabled,
    targetCurrency:
      typeof raw.targetCurrency === "string" && raw.targetCurrency.trim()
        ? raw.targetCurrency.trim().toUpperCase()
        : DEFAULT_SETTINGS.targetCurrency,
    displayMode: isValidDisplayMode(raw.displayMode)
      ? raw.displayMode
      : DEFAULT_SETTINGS.displayMode,
    theme: isValidTheme(raw.theme) ? raw.theme : DEFAULT_SETTINGS.theme,
    splitElementPrices:
      typeof raw.splitElementPrices === "boolean"
        ? raw.splitElementPrices
        : DEFAULT_SETTINGS.splitElementPrices,
    showHoverTooltip:
      typeof raw.showHoverTooltip === "boolean"
        ? raw.showHoverTooltip
        : DEFAULT_SETTINGS.showHoverTooltip,
    customTooltip:
      typeof raw.customTooltip === "boolean"
        ? raw.customTooltip
        : DEFAULT_SETTINGS.customTooltip,
    onboardingCompleted:
      typeof raw.onboardingCompleted === "boolean"
        ? raw.onboardingCompleted
        : DEFAULT_SETTINGS.onboardingCompleted,
    siteConfigs: normalizeSiteConfigs(raw.siteConfigs, raw.siteOverrides),
    excludedSites: normalizeExcludedSites(raw.excludedSites),
  };
}

export async function getSettings(): Promise<ExtensionSettings> {
  if (!hasChromeStorage()) {
    try {
      const saved = localStorage.getItem(LOCAL_FALLBACK_SETTINGS_KEY);
      if (saved) {
        return normalizeSettings(JSON.parse(saved) as Record<string, unknown>);
      }
    } catch {
      // Ignore storage access errors in fallback mode
    }
    return { ...DEFAULT_SETTINGS };
  }

  const raw = await chrome.storage.sync.get([
    ...SETTINGS_KEYS,
    "siteOverrides",
  ]);
  return normalizeSettings(raw);
}

export async function updateSettings(
  patch: Partial<ExtensionSettings>,
): Promise<ExtensionSettings> {
  const current = await getSettings();
  const next = normalizeSettings({ ...current, ...patch });

  const sanitizedPatch: Partial<ExtensionSettings> = { ...patch };
  if ("siteConfigs" in patch) {
    sanitizedPatch.siteConfigs = next.siteConfigs;
  }
  if ("excludedSites" in patch) {
    sanitizedPatch.excludedSites = next.excludedSites;
  }

  if (!hasChromeStorage()) {
    try {
      localStorage.setItem(LOCAL_FALLBACK_SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // Ignore fallback write error
    }
    return next;
  }

  await chrome.storage.sync.set(sanitizedPatch);
  return next;
}

export async function getRatesCache(): Promise<RatesCache | null> {
  if (!hasChromeStorage()) {
    try {
      const raw = localStorage.getItem(LOCAL_FALLBACK_RATES_KEY);
      return raw ? (JSON.parse(raw) as RatesCache) : null;
    } catch {
      return null;
    }
  }

  const result = await chrome.storage.local.get(RATES_CACHE_KEY);
  const candidate = result[RATES_CACHE_KEY];
  if (
    candidate &&
    typeof candidate === "object" &&
    "rates" in candidate &&
    "fetchedAt" in candidate
  ) {
    return candidate as RatesCache;
  }
  return null;
}

export async function setRatesCache(cache: RatesCache): Promise<void> {
  if (!hasChromeStorage()) {
    try {
      localStorage.setItem(LOCAL_FALLBACK_RATES_KEY, JSON.stringify(cache));
    } catch {
      // Ignore fallback write error
    }
    return;
  }

  await chrome.storage.local.set({ [RATES_CACHE_KEY]: cache });
}

export async function migrateLegacyStorage(): Promise<void> {
  if (!hasChromeStorage()) {
    return;
  }

  const legacySyncKeys = [
    "siteOverrides",
    "autoDetectCurrency",
    "initialCurrency",
    "initialCurrencyPrefix",
    "cdnResponse",
    "currenciesJSON",
  ];

  const [syncData, localData] = await Promise.all([
    chrome.storage.sync.get([...SETTINGS_KEYS, ...legacySyncKeys]),
    chrome.storage.local.get([
      "initialCurrency",
      "initialCurrencyPrefix",
      "extensionEnabled",
    ]),
  ]);

  const toWrite: Partial<ExtensionSettings> = {};

  if (syncData.targetCurrency === undefined) {
    toWrite.targetCurrency = DEFAULT_SETTINGS.targetCurrency;
  }
  if (syncData.displayMode === undefined) {
    toWrite.displayMode = DEFAULT_SETTINGS.displayMode;
  }
  if (syncData.extensionEnabled === undefined) {
    toWrite.extensionEnabled =
      typeof localData.extensionEnabled === "boolean"
        ? localData.extensionEnabled
        : DEFAULT_SETTINGS.extensionEnabled;
  }
  if (syncData.theme === undefined) {
    toWrite.theme = DEFAULT_SETTINGS.theme;
  }
  if (syncData.splitElementPrices === undefined) {
    toWrite.splitElementPrices = DEFAULT_SETTINGS.splitElementPrices;
  }
  if (syncData.showHoverTooltip === undefined) {
    toWrite.showHoverTooltip = DEFAULT_SETTINGS.showHoverTooltip;
  }
  if (syncData.customTooltip === undefined) {
    toWrite.customTooltip = DEFAULT_SETTINGS.customTooltip;
  }
  if (syncData.onboardingCompleted === undefined) {
    toWrite.onboardingCompleted = DEFAULT_SETTINGS.onboardingCompleted;
  }
  if (syncData.siteConfigs === undefined) {
    toWrite.siteConfigs = normalizeSiteConfigs(
      undefined,
      syncData.siteOverrides,
    );
  }
  if (syncData.excludedSites === undefined) {
    toWrite.excludedSites = DEFAULT_SETTINGS.excludedSites;
  }

  if (Object.keys(toWrite).length > 0) {
    await chrome.storage.sync.set(toWrite);
  }

  const keysToRemoveFromSync = legacySyncKeys.filter((k) => k in syncData);
  if (keysToRemoveFromSync.length > 0) {
    await chrome.storage.sync.remove(keysToRemoveFromSync);
  }

  if (
    "initialCurrency" in localData ||
    "initialCurrencyPrefix" in localData ||
    "extensionEnabled" in localData
  ) {
    await chrome.storage.local.remove([
      "initialCurrency",
      "initialCurrencyPrefix",
      "extensionEnabled",
    ]);
  }
}
