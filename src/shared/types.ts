export type ThemePreference = "system" | "light" | "dark";
export type DisplayMode = "replace" | "tooltip";

export interface SiteManualConfig {
  currency: string;
  prefix?: string;
}

export interface ExtensionSettings {
  extensionEnabled: boolean;
  targetCurrency: string;
  displayMode: DisplayMode;
  theme: ThemePreference;
  splitElementPrices: boolean;
  showHoverTooltip: boolean;
  customTooltip: boolean;
  onboardingCompleted: boolean;
  siteConfigs: Record<string, SiteManualConfig>;
  excludedSites: string[];
}

export type RateProvider = "open-er-api" | "fawazahmed0-cdn";

export interface RatesCache {
  base: "USD";
  rates: Record<string, number>;
  fetchedAt: number;
  provider: RateProvider;
  nextUpdateAt?: number;
}

export interface CurrencyInfo {
  code: string;
  name: string;
  symbol: string;
}

export type DetectionSource =
  | "override"
  | "metadata"
  | "url"
  | "domain"
  | "locale"
  | "page"
  | "fallback"
  | "manual";

export interface PageStatusResponse {
  hostname: string;
  detectedCurrency: string | null;
  detectionReason: string;
  detectionSource: DetectionSource;
  effectiveCurrency: string;
  isSiteExcluded: boolean;
  isOverridden: boolean;
  isSameAsTarget: boolean;
  convertedCount: number;
}

export interface GetRatesMessage {
  type: "GET_RATES";
  forceRefresh?: boolean;
}

export interface GetExchangeRateMessage {
  type: "GET_EXCHANGE_RATE";
  from: string;
  to: string;
}

export interface GetPageStatusMessage {
  type: "GET_PAGE_STATUS";
}

export type RuntimeMessage =
  | GetRatesMessage
  | GetExchangeRateMessage
  | GetPageStatusMessage;

export type RatesResponse =
  | {
      ok: true;
      cache: RatesCache;
    }
  | {
      ok: false;
      error: string;
      staleCache?: RatesCache;
    };

export type ExchangeRateResponse =
  | {
      ok: true;
      rate: number;
      fetchedAt: number;
      provider: RateProvider;
      stale?: boolean;
    }
  | {
      ok: false;
      error: string;
    };
