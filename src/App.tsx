import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowUpDown,
  Globe,
  Monitor,
  Moon,
  PanelRightOpen,
  Pause,
  Play,
  RefreshCw,
  Settings,
  Sun,
  X,
} from "lucide-react";
import { CurrencyCombobox } from "./components/CurrencyCombobox";
import { GuidedTour } from "./components/GuidedTour";
import { LogoMark } from "./components/LogoMark";
import { OnboardingView } from "./components/OnboardingView";
import { QuickCalculator } from "./components/QuickCalculator";
import { SettingsView } from "./components/SettingsView";
import { SwissSwitch } from "./components/SwissSwitch";
import { TOUR_STEPS, type TourStepId } from "./components/tourSteps";
import { useTheme } from "./hooks/useTheme";
import {
  buildCurrencyList,
  computeRate,
  getCurrencySymbol,
} from "./shared/currencies";
import {
  DEFAULT_SETTINGS,
  getSettings,
  updateSettings,
} from "./shared/storage";
import type {
  ExtensionSettings,
  PageStatusResponse,
  RatesCache,
  RatesResponse,
  ThemePreference,
} from "./shared/types";

const THEME_CYCLE: ThemePreference[] = ["system", "light", "dark"];

function formatRateDisplay(rate: number): string {
  if (rate >= 100) {
    return rate.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }
  if (rate >= 1) {
    return rate.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    });
  }
  return rate.toLocaleString("en-US", {
    minimumFractionDigits: 4,
    maximumFractionDigits: 6,
  });
}

function formatRelativeTime(timestamp: number, now: number): string {
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

export function App() {
  const [view, setView] = useState<"main" | "settings">("main");
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [tourStepIndex, setTourStepIndex] = useState<number | null>(null);
  const [ratesCache, setRatesCache] = useState<RatesCache | null>(null);
  const [rateError, setRateError] = useState<string | null>(null);
  const [loadingRates, setLoadingRates] = useState(true);
  const [pageStatus, setPageStatus] = useState<PageStatusResponse | null>(null);
  const [previewFromCurrency, setPreviewFromCurrency] = useState("USD");
  const [now, setNow] = useState(() => Date.now());

  useTheme(settings.theme);

  const loadPageStatus = useCallback(async () => {
    if (typeof chrome === "undefined" || !chrome.tabs?.query) return;
    try {
      const [tab] = await chrome.tabs.query({
        active: true,
        lastFocusedWindow: true,
      });
      if (tab?.id === undefined) {
        setPageStatus(null);
        return;
      }
      const status = (await chrome.tabs.sendMessage(tab.id, {
        type: "GET_PAGE_STATUS",
      })) as PageStatusResponse | undefined;
      setPageStatus(status ?? null);
    } catch {
      setPageStatus(null);
    }
  }, []);

  const loadRates = useCallback(async (forceRefresh = false) => {
    setLoadingRates(true);
    setRateError(null);

    try {
      if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
        const res = (await chrome.runtime.sendMessage({
          type: "GET_RATES",
          forceRefresh,
        })) as RatesResponse;

        if (res?.ok) {
          setRatesCache(res.cache);
          setRateError(null);
        } else {
          if (res?.staleCache) {
            setRatesCache(res.staleCache);
          }
          setRateError(res?.error || "Unable to fetch live rates");
        }
      } else {
        const response = await fetch("https://open.er-api.com/v6/latest/USD");
        const data = (await response.json()) as {
          result?: string;
          rates?: Record<string, number>;
        };
        if (data.result === "success" && data.rates) {
          setRatesCache({
            base: "USD",
            rates: data.rates,
            fetchedAt: Date.now(),
            provider: "open-er-api",
          });
        } else {
          setRateError("Preview rate fetch failed");
        }
      }
    } catch (error) {
      setRateError(
        error instanceof Error ? error.message : "Failed to contact rate service",
      );
    } finally {
      setLoadingRates(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void getSettings().then((loaded) => {
      if (cancelled) return;
      setSettings(loaded);
      setSettingsLoaded(true);
      if (!loaded.onboardingCompleted) {
        setShowOnboarding(true);
      }
    });
    void loadRates(false);
    void loadPageStatus();

    const ticker = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(ticker);
    };
  }, [loadPageStatus, loadRates]);

  const applySetting = useCallback(
    (patch: Partial<ExtensionSettings>) => {
      setSettings((prev) => ({ ...prev, ...patch }));
      void updateSettings(patch).then(() => {
        window.setTimeout(() => void loadPageStatus(), 150);
      });
    },
    [loadPageStatus],
  );

  const activeHost = pageStatus?.hostname || null;
  const siteManualConfig = activeHost
    ? settings.siteConfigs[activeHost]
    : undefined;
  const isSiteManual = Boolean(siteManualConfig);

  const effectiveFromCurrency =
    siteManualConfig?.currency ??
    pageStatus?.effectiveCurrency ??
    previewFromCurrency;

  const isSiteExcluded = Boolean(
    activeHost && settings.excludedSites.includes(activeHost),
  );

  const handleSetSiteAuto = () => {
    if (!activeHost) return;
    const nextConfigs = { ...settings.siteConfigs };
    delete nextConfigs[activeHost];
    applySetting({ siteConfigs: nextConfigs });
  };

  const handleSetSiteManual = () => {
    if (!activeHost) return;
    applySetting({
      siteConfigs: {
        ...settings.siteConfigs,
        [activeHost]: {
          currency: effectiveFromCurrency,
          prefix: siteManualConfig?.prefix ?? "",
        },
      },
    });
  };

  const handleFromCurrencyChange = (code: string) => {
    if (activeHost) {
      applySetting({
        siteConfigs: {
          ...settings.siteConfigs,
          [activeHost]: {
            currency: code,
            prefix: "",
          },
        },
      });
      return;
    }
    setPreviewFromCurrency(code);
  };

  const handleSitePrefixChange = (prefix: string) => {
    if (!activeHost) return;
    applySetting({
      siteConfigs: {
        ...settings.siteConfigs,
        [activeHost]: {
          currency: effectiveFromCurrency,
          prefix,
        },
      },
    });
  };

  const handleToggleSiteExcluded = () => {
    if (!activeHost) return;
    const nextExcluded = isSiteExcluded
      ? settings.excludedSites.filter((item) => item !== activeHost)
      : [...settings.excludedSites, activeHost];
    applySetting({ excludedSites: nextExcluded });
  };

  const handleSwap = () => {
    const nextTarget = effectiveFromCurrency;
    const nextFrom = settings.targetCurrency;

    if (activeHost) {
      applySetting({
        targetCurrency: nextTarget,
        siteConfigs: {
          ...settings.siteConfigs,
          [activeHost]: {
            currency: nextFrom,
            prefix: "",
          },
        },
      });
      return;
    }

    setPreviewFromCurrency(nextFrom);
    applySetting({ targetCurrency: nextTarget });
  };

  const cycleTheme = () => {
    const idx = THEME_CYCLE.indexOf(settings.theme);
    const next = THEME_CYCLE[(idx + 1) % THEME_CYCLE.length];
    applySetting({ theme: next });
  };

  const handleOpenSidePanel = async () => {
    if (typeof chrome === "undefined" || !chrome.sidePanel?.open) return;
    try {
      const currentWindow = await chrome.windows.getCurrent();
      if (currentWindow.id !== undefined) {
        await chrome.sidePanel.open({ windowId: currentWindow.id });
        window.close();
      }
    } catch {
      // Ignore if sidePanel API is unavailable in current context
    }
  };

  const currencies = useMemo(() => {
    const codes = ratesCache ? Object.keys(ratesCache.rates) : [];
    return buildCurrencyList(codes);
  }, [ratesCache]);

  const currentRate = useMemo(() => {
    if (!ratesCache) return null;
    return computeRate(
      ratesCache.rates,
      effectiveFromCurrency,
      settings.targetCurrency,
    );
  }, [ratesCache, effectiveFromCurrency, settings.targetCurrency]);

  const canOpenSidePanel =
    typeof chrome !== "undefined" && Boolean(chrome.sidePanel?.open);

  const themeIcon =
    settings.theme === "dark" ? (
      <Moon className="h-3.5 w-3.5" />
    ) : settings.theme === "light" ? (
      <Sun className="h-3.5 w-3.5" />
    ) : (
      <Monitor className="h-3.5 w-3.5" />
    );

  const providerLabel =
    ratesCache?.provider === "fawazahmed0-cdn"
      ? "jsDelivr"
      : "ExchangeRate-API";

  const conversionIsPaused = !settings.extensionEnabled || isSiteExcluded;

  const tourSteps = useMemo(() => {
    const hasSiteStrip = Boolean(activeHost && pageStatus);
    return hasSiteStrip
      ? TOUR_STEPS
      : TOUR_STEPS.filter((step) => step.id !== "site-strip");
  }, [activeHost, pageStatus]);

  const activeTourId: TourStepId | null =
    tourStepIndex !== null && view === "main" && !showOnboarding
      ? (tourSteps[tourStepIndex]?.id ?? null)
      : null;

  useEffect(() => {
    if (!activeTourId) return;
    const el = document.querySelector(`[data-tour="${activeTourId}"]`);
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [activeTourId]);

  const handleOnboardingComplete = (startTour: boolean) => {
    applySetting({ onboardingCompleted: true });
    setShowOnboarding(false);
    setView("main");
    setTourStepIndex(startTour ? 0 : null);
  };

  const handleReplayOnboarding = () => {
    setTourStepIndex(null);
    setView("main");
    setShowOnboarding(true);
  };

  const handleReplayTour = () => {
    setShowOnboarding(false);
    setView("main");
    setTourStepIndex(0);
  };

  const tourSectionClass = (id: TourStepId) => {
    if (!activeTourId) return "";
    if (activeTourId === id) {
      return "relative z-20 ring-2 ring-inset ring-[var(--accent-signal)]";
    }
    return "opacity-45 transition-opacity duration-120";
  };

  return (
    <div className="min-h-screen w-full min-w-[360px] bg-[var(--surface-canvas)] text-[var(--ink-primary)] flex justify-center">
      <div className="flex w-full max-w-[540px] flex-col border-x border-[var(--rule-hairline)]">
        {/* Masthead */}
        <header className="flex items-center justify-between border-b border-[var(--rule-hairline)] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <LogoMark className="h-5 w-5 shrink-0" />
            <div className="flex items-center gap-2">
              <h1 className="cap-trim text-sm font-bold uppercase leading-none tracking-[0.12em] text-[var(--ink-primary)]">
                ExChangeIt
              </h1>
              <span
                title={
                  conversionIsPaused
                    ? "Conversion paused"
                    : "Conversion active"
                }
                className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${
                  conversionIsPaused
                    ? "border border-[var(--ink-muted)] bg-transparent"
                    : "bg-[var(--accent-signal)]"
                }`}
              />
            </div>
          </div>

          <div
            data-tour="header-controls"
            data-tour-active={
              activeTourId === "header-controls" ? "true" : undefined
            }
            className={`flex items-center gap-2 ${
              activeTourId === "header-controls"
                ? "relative z-20 rounded-[2px] ring-2 ring-[var(--accent-signal)] ring-offset-2 ring-offset-[var(--surface-canvas)]"
                : activeTourId &&
                    activeTourId !== "settings-btn" &&
                    activeTourId !== "pause-controls"
                  ? "opacity-45 transition-opacity duration-120"
                  : ""
            }`}
          >
            <button
              type="button"
              onClick={cycleTheme}
              title={`Theme: ${settings.theme}`}
              aria-label={`Theme: ${settings.theme}`}
              className="flex h-7 w-7 items-center justify-center rounded-[2px] border border-[var(--rule-hairline)] text-[var(--ink-secondary)] transition-colors duration-120 hover:border-[var(--rule-strong)] hover:text-[var(--ink-primary)]"
            >
              {themeIcon}
            </button>

            {canOpenSidePanel && (
              <button
                type="button"
                onClick={handleOpenSidePanel}
                title="Open in Side Panel"
                aria-label="Open in Side Panel"
                className="flex h-7 w-7 items-center justify-center rounded-[2px] border border-[var(--rule-hairline)] text-[var(--ink-secondary)] transition-colors duration-120 hover:border-[var(--rule-strong)] hover:text-[var(--ink-primary)]"
              >
                <PanelRightOpen className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              data-tour="settings-btn"
              data-tour-active={
                activeTourId === "settings-btn" ? "true" : undefined
              }
              onClick={() => {
                setTourStepIndex(null);
                setShowOnboarding(false);
                setView((prev) => (prev === "settings" ? "main" : "settings"));
              }}
              title="Settings"
              aria-label="Settings"
              aria-pressed={view === "settings"}
              className={`flex h-7 w-7 items-center justify-center rounded-[2px] border transition-colors duration-120 ${
                activeTourId === "settings-btn"
                  ? "relative z-20 border-[var(--accent-signal)] ring-2 ring-[var(--accent-signal)] ring-offset-2 ring-offset-[var(--surface-canvas)] text-[var(--ink-primary)]"
                  : view === "settings"
                    ? "border-[var(--rule-strong)] bg-[var(--ink-primary)] text-[var(--surface-canvas)]"
                    : "border-[var(--rule-hairline)] text-[var(--ink-secondary)] hover:border-[var(--rule-strong)] hover:text-[var(--ink-primary)]"
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
            </button>

            <div
              data-tour="pause-controls"
              data-tour-active={
                activeTourId === "pause-controls" ? "true" : undefined
              }
              className={`ml-1 flex items-center border-l border-[var(--rule-hairline)] pl-3 ${
                activeTourId === "pause-controls"
                  ? "relative z-20 rounded-[2px] ring-2 ring-[var(--accent-signal)] ring-offset-2 ring-offset-[var(--surface-canvas)]"
                  : ""
              }`}
            >
              <SwissSwitch
                checked={settings.extensionEnabled}
                onChange={(next) => applySetting({ extensionEnabled: next })}
                label="Toggle webpage currency conversion"
                signalOn
              />
            </div>
          </div>
        </header>

        {!settingsLoaded ? (
          <div className="flex-1" />
        ) : showOnboarding ? (
          <OnboardingView
            settings={settings}
            currencies={currencies}
            rates={ratesCache?.rates ?? null}
            onUpdate={applySetting}
            onComplete={handleOnboardingComplete}
          />
        ) : view === "settings" ? (
          <SettingsView
            settings={settings}
            currencies={currencies}
            rates={ratesCache?.rates ?? null}
            onUpdate={applySetting}
            onBack={() => setView("main")}
            onReplayOnboarding={handleReplayOnboarding}
            onReplayTour={handleReplayTour}
          />
        ) : (
          <>
            {/* Active Site Strip */}
        {activeHost && pageStatus && (
          <section
            data-tour="site-strip"
            data-tour-active={activeTourId === "site-strip" ? "true" : undefined}
            className={`flex items-center justify-between gap-2 border-b border-[var(--rule-hairline)] bg-[var(--surface-subtle)] px-4 py-2 ${
              activeTourId === "pause-controls"
                ? ""
                : tourSectionClass("site-strip")
            }`}
          >
            <div className="flex min-w-0 items-center gap-2">
              <Globe className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
              <span className="cap-trim truncate py-[3px] text-xs font-medium leading-none text-[var(--ink-primary)]">
                {activeHost}
              </span>
              <span
                title={pageStatus.detectionReason}
                className="inline-flex h-5 shrink-0 cursor-help items-center justify-center rounded-[2px] border border-[var(--rule-hairline)] bg-[var(--surface-elevated)] px-1.5 text-[10px] font-semibold uppercase leading-none tracking-[0.04em] text-[var(--ink-secondary)] tabular-nums"
              >
                <span className="cap-trim -mr-[0.04em]">
                  {pageStatus.isSameAsTarget && !isSiteManual
                    ? `Already ${settings.targetCurrency}`
                    : isSiteManual
                      ? `${effectiveFromCurrency} · Manual`
                      : `${effectiveFromCurrency} · Auto`}
                </span>
              </span>
              {isSiteManual && (
                <button
                  type="button"
                  onClick={handleSetSiteAuto}
                  className="inline-flex h-5 shrink-0 items-center text-[10px] font-semibold uppercase leading-none tracking-[0.04em] text-[var(--ink-muted)] underline decoration-1 underline-offset-2 hover:text-[var(--ink-primary)]"
                >
                  <span className="cap-trim">Reset</span>
                </button>
              )}
            </div>

            <button
              type="button"
              data-tour="pause-controls"
              data-tour-active={
                activeTourId === "pause-controls" ? "true" : undefined
              }
              onClick={handleToggleSiteExcluded}
              title={
                isSiteExcluded
                  ? `Resume on ${activeHost}`
                  : `Pause on ${activeHost}`
              }
              className={`inline-flex h-6 shrink-0 items-center justify-center gap-1 rounded-[2px] border px-2 text-[10px] font-semibold uppercase leading-none tracking-[0.04em] transition-colors duration-120 ${
                activeTourId === "pause-controls"
                  ? "relative z-20 ring-2 ring-[var(--accent-signal)] ring-offset-2 ring-offset-[var(--surface-subtle)] "
                  : ""
              }${
                isSiteExcluded
                  ? "border-[var(--accent-signal)] text-[var(--accent-signal)] hover:bg-[var(--accent-signal)] hover:text-[var(--accent-signal-ink)]"
                  : "border-[var(--rule-hairline)] bg-[var(--surface-elevated)] text-[var(--ink-secondary)] hover:border-[var(--rule-strong)] hover:text-[var(--ink-primary)]"
              }`}
            >
              {isSiteExcluded ? (
                <>
                  <Play className="h-3 w-3 shrink-0" />
                  <span className="cap-trim -mr-[0.04em]">Paused</span>
                </>
              ) : (
                <>
                  <Pause className="h-3 w-3 shrink-0" />
                  <span className="cap-trim -mr-[0.04em]">Pause</span>
                </>
              )}
            </button>
          </section>
        )}

        {/* Live Rate Strip */}
        <section
          className={`border-b border-[var(--rule-hairline)] px-4 py-3.5 ${
            activeTourId ? "opacity-45 transition-opacity duration-120" : ""
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            {loadingRates && !ratesCache ? (
              <div className="h-7 w-48 animate-pulse rounded-[2px] bg-[var(--surface-subtle)]" />
            ) : currentRate !== null ? (
              <div className="text-xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)] tabular-nums">
                1 {effectiveFromCurrency} = {formatRateDisplay(currentRate)}{" "}
                {settings.targetCurrency}
              </div>
            ) : (
              <div className="text-sm font-medium text-[var(--accent-signal)]">
                Rate unavailable for {effectiveFromCurrency} →{" "}
                {settings.targetCurrency}
              </div>
            )}

            <div className="flex shrink-0 items-center gap-1.5">
              {ratesCache && (
                <span className="cap-trim text-[11px] leading-none text-[var(--ink-muted)] tabular-nums">
                  {formatRelativeTime(ratesCache.fetchedAt, now)}
                </span>
              )}
              <button
                type="button"
                onClick={() => void loadRates(true)}
                disabled={loadingRates}
                title="Refresh exchange rates"
                aria-label="Refresh exchange rates"
                className="inline-flex h-6 w-6 items-center justify-center rounded-[2px] text-[var(--ink-secondary)] transition-colors duration-120 hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)] disabled:opacity-40"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 shrink-0 ${loadingRates ? "animate-spin" : ""}`}
                />
              </button>
            </div>
          </div>

          {rateError && (
            <div className="mt-2 flex items-center justify-between gap-2 rounded-[2px] border border-[var(--accent-signal)] px-2.5 py-1.5 text-[11px] text-[var(--accent-signal)]">
              <span className="truncate">
                {ratesCache
                  ? "Using cached rates — live refresh failed."
                  : rateError}
              </span>
              <button
                type="button"
                onClick={() => void loadRates(true)}
                className="shrink-0 text-[10px] font-semibold uppercase underline"
              >
                Retry
              </button>
            </div>
          )}
        </section>

        {/* Currency Pair Grid */}
        <section
          data-tour="currency-pair"
          data-tour-active={
            activeTourId === "currency-pair" ? "true" : undefined
          }
          className={`border-b border-[var(--rule-hairline)] px-4 py-4 ${tourSectionClass("currency-pair")}`}
        >
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="cap-trim text-[10px] font-semibold uppercase leading-none tracking-[0.08em] text-[var(--ink-secondary)]">
              From
            </span>
            {activeHost && (
              <div
                role="group"
                aria-label="Source currency mode for this website"
                className="inline-flex items-center rounded-[2px] border border-[var(--rule-hairline)] bg-[var(--surface-elevated)] p-0.5"
              >
                <button
                  type="button"
                  onClick={handleSetSiteAuto}
                  className={`inline-flex h-5 items-center justify-center rounded-[1px] px-2 text-[10px] font-semibold uppercase leading-none tracking-[0.04em] transition-colors duration-120 ${
                    !isSiteManual
                      ? "bg-[var(--ink-primary)] text-[var(--surface-canvas)]"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  <span className="cap-trim -mr-[0.04em]">Auto</span>
                </button>
                <button
                  type="button"
                  onClick={handleSetSiteManual}
                  className={`inline-flex h-5 items-center justify-center rounded-[1px] px-2 text-[10px] font-semibold uppercase leading-none tracking-[0.04em] transition-colors duration-120 ${
                    isSiteManual
                      ? "bg-[var(--ink-primary)] text-[var(--surface-canvas)]"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  <span className="cap-trim -mr-[0.04em]">Manual</span>
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)_36px] items-stretch gap-2">
            <div className="flex min-w-0 flex-col gap-2.5">
              <CurrencyCombobox
                label=""
                value={effectiveFromCurrency}
                currencies={currencies}
                onChange={handleFromCurrencyChange}
              />

              <CurrencyCombobox
                label="To"
                value={settings.targetCurrency}
                currencies={currencies}
                onChange={(code) => applySetting({ targetCurrency: code })}
              />
            </div>

            <button
              type="button"
              onClick={handleSwap}
              title="Swap currencies"
              aria-label="Swap currencies"
              className="flex w-9 items-center justify-center rounded-[2px] border border-[var(--rule-hairline)] bg-[var(--surface-elevated)] text-[var(--ink-secondary)] transition-colors duration-120 hover:border-[var(--rule-strong)] hover:text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rule-strong)]"
            >
              <ArrowUpDown className="h-3.5 w-3.5 shrink-0" />
            </button>
          </div>
        </section>

        {/* Quick Convert Calculator */}
        <section
          data-tour="quick-convert"
          data-tour-active={
            activeTourId === "quick-convert" ? "true" : undefined
          }
          className={`border-b border-[var(--rule-hairline)] px-4 py-3.5 ${tourSectionClass("quick-convert")}`}
        >
          <QuickCalculator
            fromCode={effectiveFromCurrency}
            toCode={settings.targetCurrency}
            rate={currentRate}
          />
        </section>

        {/* Custom Prefix Override (Manual per-site only) */}
        {isSiteManual && activeHost && (
          <section
            className={`border-b border-[var(--rule-hairline)] px-4 py-3.5 ${
              activeTourId ? "opacity-45 transition-opacity duration-120" : ""
            }`}
          >
            <label
              htmlFor="prefix-input"
              className="cap-trim mb-1.5 block text-[10px] font-semibold uppercase leading-none tracking-[0.08em] text-[var(--ink-secondary)]"
            >
              Custom Prefix ({activeHost})
            </label>

            <div className="flex h-9 items-center rounded-[2px] border border-[var(--rule-hairline)] bg-[var(--surface-elevated)] px-2.5 focus-within:border-[var(--rule-strong)]">
              <input
                id="prefix-input"
                type="text"
                value={siteManualConfig?.prefix ?? ""}
                onChange={(e) => handleSitePrefixChange(e.target.value)}
                placeholder={`Default (${getCurrencySymbol(effectiveFromCurrency)})`}
                className="w-full bg-transparent text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
              />
              {siteManualConfig?.prefix && (
                <button
                  type="button"
                  onClick={() => handleSitePrefixChange("")}
                  title="Reset prefix"
                  aria-label="Clear custom prefix"
                  className="ml-1 rounded-[2px] p-0.5 text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </section>
        )}
          </>
        )}

        {tourStepIndex !== null && view === "main" && !showOnboarding && (
          <GuidedTour
            steps={tourSteps}
            stepIndex={tourStepIndex}
            onNext={() =>
              setTourStepIndex((prev) =>
                prev === null || prev + 1 >= tourSteps.length ? null : prev + 1,
              )
            }
            onBack={() =>
              setTourStepIndex((prev) =>
                prev === null || prev <= 0 ? 0 : prev - 1,
              )
            }
            onClose={() => setTourStepIndex(null)}
          />
        )}

        {/* Minimal Footer */}
        <footer className="mt-auto flex items-center justify-end px-4 py-2.5 text-[10px] uppercase tracking-[0.04em] text-[var(--ink-muted)]">
          <span>Rates: {providerLabel}</span>
        </footer>
      </div>
    </div>
  );
}

export default App;
