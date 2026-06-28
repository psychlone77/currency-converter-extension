import type { CurrencyInfo } from "./types";

export const POPULAR_CURRENCIES = [
  "USD",
  "EUR",
  "GBP",
  "LKR",
  "INR",
  "JPY",
  "AUD",
  "CAD",
  "CHF",
  "SGD",
] as const;

const currencyDisplayNames = (() => {
  try {
    return new Intl.DisplayNames(["en"], { type: "currency" });
  } catch {
    return null;
  }
})();

export function getCurrencySymbol(code: string): string {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return "";

  try {
    const parts = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: normalized,
      currencyDisplay: "narrowSymbol",
    }).formatToParts(1);
    return parts.find((part) => part.type === "currency")?.value || normalized;
  } catch {
    return normalized;
  }
}

export function getCurrencyName(code: string): string {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return "";

  try {
    return currencyDisplayNames?.of(normalized) || normalized;
  } catch {
    return normalized;
  }
}

function getFallbackIsoCodes(): string[] {
  try {
    const intlWithSupported = Intl as typeof Intl & {
      supportedValuesOf?: (key: string) => string[];
    };
    if (typeof intlWithSupported.supportedValuesOf === "function") {
      return intlWithSupported.supportedValuesOf("currency");
    }
  } catch {
    // Ignore unsupported environment
  }
  return [...POPULAR_CURRENCIES];
}

export function buildCurrencyList(rateCodes: string[]): CurrencyInfo[] {
  const sourceCodes =
    rateCodes.length > 0 ? rateCodes : getFallbackIsoCodes();

  const uniqueCodes = Array.from(
    new Set(
      sourceCodes
        .map((c) => c.trim().toUpperCase())
        .filter((c) => /^[A-Z]{3}$/.test(c)),
    ),
  ).sort();

  return uniqueCodes.map((code) => ({
    code,
    name: getCurrencyName(code),
    symbol: getCurrencySymbol(code),
  }));
}

export function computeRate(
  rates: Record<string, number>,
  from: string,
  to: string,
): number | null {
  const fromCode = from.trim().toUpperCase();
  const toCode = to.trim().toUpperCase();
  if (!fromCode || !toCode) return null;

  const fromRate = rates[fromCode];
  const toRate = rates[toCode];

  if (
    !Number.isFinite(fromRate) ||
    fromRate <= 0 ||
    !Number.isFinite(toRate) ||
    toRate <= 0
  ) {
    return null;
  }

  if (fromCode === toCode) return 1;
  return toRate / fromRate;
}
