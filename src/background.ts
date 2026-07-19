import { computeRate } from "./shared/currencies";
import {
  getRatesCache,
  migrateLegacyStorage,
  setRatesCache,
} from "./shared/storage";
import type {
  ExchangeRateResponse,
  RatesCache,
  RatesResponse,
  RuntimeMessage,
} from "./shared/types";

const OPEN_ER_API_URL = "https://open.er-api.com/v6/latest/USD";
const CDN_FALLBACK_URL =
  "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json";
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

let inFlightFetch: Promise<RatesResponse> | null = null;

chrome.runtime.onInstalled.addListener(async () => {
  try {
    await migrateLegacyStorage();
    await getOrFetchRates(false);
  } catch (error) {
    console.error("ExChangeIt initialization error:", error);
  }
});

function sanitizeRatesMap(
  rawRates: Record<string, unknown>,
): Record<string, number> {
  const normalized: Record<string, number> = { USD: 1 };
  for (const [key, value] of Object.entries(rawRates)) {
    const code = key.trim().toUpperCase();
    if (
      /^[A-Z]{3}$/.test(code) &&
      typeof value === "number" &&
      Number.isFinite(value) &&
      value > 0
    ) {
      normalized[code] = value;
    }
  }
  return normalized;
}

async function fetchFromPrimary(): Promise<RatesCache> {
  const response = await fetch(OPEN_ER_API_URL);
  if (!response.ok) {
    throw new Error(`Primary API returned HTTP ${response.status}`);
  }
  const data = (await response.json()) as {
    result?: string;
    rates?: Record<string, unknown>;
    time_next_update_unix?: number;
  };
  if (data.result !== "success" || !data.rates || typeof data.rates !== "object") {
    throw new Error("Primary API returned an invalid payload");
  }
  const rates = sanitizeRatesMap(data.rates);
  if (Object.keys(rates).length < 10) {
    throw new Error("Primary API returned insufficient currency codes");
  }
  return {
    base: "USD",
    rates,
    fetchedAt: Date.now(),
    provider: "open-er-api",
    nextUpdateAt:
      typeof data.time_next_update_unix === "number"
        ? data.time_next_update_unix * 1000
        : undefined,
  };
}

async function fetchFromFallback(): Promise<RatesCache> {
  const response = await fetch(CDN_FALLBACK_URL);
  if (!response.ok) {
    throw new Error(`Fallback CDN returned HTTP ${response.status}`);
  }
  const data = (await response.json()) as {
    usd?: Record<string, unknown>;
  };
  if (!data.usd || typeof data.usd !== "object") {
    throw new Error("Fallback CDN returned an invalid payload");
  }
  const rates = sanitizeRatesMap(data.usd);
  if (Object.keys(rates).length < 10) {
    throw new Error("Fallback CDN returned insufficient currency codes");
  }
  return {
    base: "USD",
    rates,
    fetchedAt: Date.now(),
    provider: "fawazahmed0-cdn",
  };
}

function isCacheFresh(cache: RatesCache): boolean {
  const age = Date.now() - cache.fetchedAt;
  return age >= 0 && age < CACHE_TTL_MS;
}

async function fetchRatesWithFallback(): Promise<RatesResponse> {
  let primaryError = "";
  try {
    const cache = await fetchFromPrimary();
    await setRatesCache(cache);
    return { ok: true, cache };
  } catch (error) {
    primaryError = error instanceof Error ? error.message : String(error);
    console.warn("Primary rate fetch failed, trying CDN fallback:", primaryError);
  }

  try {
    const cache = await fetchFromFallback();
    await setRatesCache(cache);
    return { ok: true, cache };
  } catch (fallbackError) {
    const fallbackMessage =
      fallbackError instanceof Error
        ? fallbackError.message
        : String(fallbackError);
    console.error("All rate providers failed:", fallbackMessage);
    const staleCache = (await getRatesCache()) ?? undefined;
    return {
      ok: false,
      error: `Unable to fetch live rates (${primaryError}; ${fallbackMessage})`,
      staleCache,
    };
  }
}

async function getOrFetchRates(forceRefresh: boolean): Promise<RatesResponse> {
  if (!forceRefresh) {
    const cached = await getRatesCache();
    if (cached && isCacheFresh(cached)) {
      return { ok: true, cache: cached };
    }
  }

  if (!inFlightFetch) {
    inFlightFetch = fetchRatesWithFallback().finally(() => {
      inFlightFetch = null;
    });
  }
  return inFlightFetch;
}

function isRuntimeMessage(value: unknown): value is RuntimeMessage {
  return (
    typeof value === "object" &&
    value !== null &&
    "type" in value &&
    typeof (value as { type: unknown }).type === "string"
  );
}

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  if (!isRuntimeMessage(message)) {
    return false;
  }

  if (message.type === "GET_RATES") {
    getOrFetchRates(Boolean(message.forceRefresh)).then(sendResponse);
    return true;
  }

  if (message.type === "GET_EXCHANGE_RATE") {
    getOrFetchRates(false).then((ratesRes) => {
      if (ratesRes.ok) {
        const rate = computeRate(ratesRes.cache.rates, message.from, message.to);
        if (rate === null) {
          const response: ExchangeRateResponse = {
            ok: false,
            error: `Rate unavailable for ${message.from} → ${message.to}`,
          };
          sendResponse(response);
          return;
        }
        const response: ExchangeRateResponse = {
          ok: true,
          rate,
          fetchedAt: ratesRes.cache.fetchedAt,
          provider: ratesRes.cache.provider,
        };
        sendResponse(response);
        return;
      }

      if (ratesRes.staleCache) {
        const staleRate = computeRate(
          ratesRes.staleCache.rates,
          message.from,
          message.to,
        );
        if (staleRate !== null) {
          const response: ExchangeRateResponse = {
            ok: true,
            rate: staleRate,
            fetchedAt: ratesRes.staleCache.fetchedAt,
            provider: ratesRes.staleCache.provider,
            stale: true,
          };
          sendResponse(response);
          return;
        }
      }

      const response: ExchangeRateResponse = {
        ok: false,
        error: ratesRes.error,
      };
      sendResponse(response);
    });
    return true;
  }

  return false;
});
