import { AMBIGUOUS_ISO_WORDS } from "../shared/currencySymbols";

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&");
}

const NUMBER_CORE =
  "(?:\\d{1,2}(?:,\\d{2})+,\\d{3}(?:\\.\\d+)?|\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d{1,3}(?:[ \\u00A0\\u2009\\u202F]\\d{3}(?!\\d))+(?:[.,]\\d+)?|\\d+(?:[.,]\\d+)?)";

const SYMBOL_GAP = "[ \\t\\u00A0\\u2009\\u202F]{0,2}";

const RANGE_SPLIT_REGEX = /^(.+?\d)\s*[-–—]\s*(.+)$/;

function prepareTokens(
  tokens: string[],
  allowAmbiguousIso: boolean,
): string[] {
  return Array.from(new Set(tokens.map((t) => t.trim()).filter(Boolean)))
    .filter((token) => {
      if (!allowAmbiguousIso && AMBIGUOUS_ISO_WORDS.has(token.toUpperCase())) {
        return false;
      }
      return true;
    })
    .sort((a, b) => b.length - a.length);
}

export function buildMultiTokenCurrencyRegex(
  tokens: string[],
  allowAmbiguousIso = false,
): RegExp {
  const prepared = prepareTokens(tokens, allowAmbiguousIso);
  if (prepared.length === 0) {
    return /(?!)/g;
  }

  const anyTokenEscaped = prepared.map(escapeRegExp).join("|");
  const branches: string[] = [];

  for (const token of prepared) {
    const escaped = escapeRegExp(token);
    const startsWithAlnum = /^[A-Za-z0-9]/.test(token);
    const endsWithAlnum = /[A-Za-z0-9]$/.test(token);

    const prefixLeftBoundary = startsWithAlnum ? "(?<![A-Za-z0-9])" : "";
    const suffixRightBoundary = endsWithAlnum ? "(?![A-Za-z0-9])" : "";

    const prefixForm = `${prefixLeftBoundary}(?:-${escaped}${SYMBOL_GAP}|${escaped}${SYMBOL_GAP}-?)${NUMBER_CORE}(?:[\\s\\u00A0]*[-–—][\\s\\u00A0]*(?:(?:${anyTokenEscaped})${SYMBOL_GAP})?${NUMBER_CORE})?(?![A-Za-z0-9])`;
    const suffixForm = `(?<![A-Za-z0-9])-?${NUMBER_CORE}(?:[\\s\\u00A0]*[-–—][\\s\\u00A0]*${NUMBER_CORE})?${SYMBOL_GAP}${escaped}${suffixRightBoundary}`;

    branches.push(prefixForm, suffixForm);
  }

  return new RegExp(branches.join("|"), "g");
}

export function buildCurrencyRegex(token: string): RegExp {
  return buildMultiTokenCurrencyRegex([token], true);
}

function stripTokens(value: string, sortedTokens: string[]): string {
  let result = value;
  for (const token of sortedTokens) {
    if (result.includes(token)) {
      result = result.split(token).join("");
    }
  }
  return result.trim();
}

function parseCleanedNumeric(withoutToken: string): number | null {
  const isNegative = withoutToken.startsWith("-");
  const numericRaw = withoutToken.replace(/[^0-9.,]/g, "");

  if (!numericRaw) return null;

  const lastDot = numericRaw.lastIndexOf(".");
  const lastComma = numericRaw.lastIndexOf(",");
  let normalized = numericRaw;

  if (lastDot !== -1 && lastComma !== -1) {
    if (lastComma > lastDot) {
      normalized = numericRaw.replace(/\./g, "").replace(",", ".");
    } else {
      normalized = numericRaw.replace(/,/g, "");
    }
  } else if (lastComma !== -1) {
    const commaCount = (numericRaw.match(/,/g) || []).length;
    if (commaCount === 1 && /^\d+,\d{1,2}$/.test(numericRaw)) {
      normalized = numericRaw.replace(",", ".");
    } else {
      normalized = numericRaw.replace(/,/g, "");
    }
  } else if (lastDot !== -1) {
    const dotCount = (numericRaw.match(/\./g) || []).length;
    if (dotCount > 1) {
      normalized = numericRaw.replace(/\./g, "");
    }
  }

  const parsed = Number.parseFloat(normalized);
  if (!Number.isFinite(parsed)) {
    return null;
  }

  return isNegative ? -parsed : parsed;
}

export function parseNumericAmount(match: string, token: string): number | null {
  const trimmedToken = token.trim();
  if (!trimmedToken) return null;

  const withoutToken = match.split(trimmedToken).join("").trim();
  return parseCleanedNumeric(withoutToken);
}

export function parsePriceMatch(
  match: string,
  tokens: string[],
): number[] | null {
  const sortedTokens = prepareTokens(tokens, true);
  if (sortedTokens.length === 0) return null;

  const rangeMatch = match.match(RANGE_SPLIT_REGEX);
  if (rangeMatch) {
    const leftVal = parseCleanedNumeric(stripTokens(rangeMatch[1], sortedTokens));
    const rightVal = parseCleanedNumeric(stripTokens(rangeMatch[2], sortedTokens));
    if (leftVal !== null && rightVal !== null) {
      return [leftVal, rightVal];
    }
  }

  const single = parseCleanedNumeric(stripTokens(match, sortedTokens));
  return single !== null ? [single] : null;
}

function formatNumber(value: number): string {
  return Math.abs(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function getUserLocale(): string | undefined {
  return typeof navigator !== "undefined" && navigator.language
    ? navigator.language
    : undefined;
}

function formatLocaleNumber(
  value: number,
  locale?: string,
  omitWholeDecimals = false,
): string {
  const rounded = Math.round(Math.abs(value) * 100) / 100;
  const fractionDigits = omitWholeDecimals && Number.isInteger(rounded) ? 0 : 2;
  const targetLocale = locale ?? getUserLocale();
  const options: Intl.NumberFormatOptions = {
    useGrouping: true,
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  };

  try {
    return new Intl.NumberFormat(targetLocale, options).format(rounded);
  } catch {
    return new Intl.NumberFormat(undefined, options).format(rounded);
  }
}

export function formatSignedLocaleNumber(
  value: number,
  locale?: string,
  omitWholeDecimals = true,
): string {
  const rounded = Math.round(Math.abs(value) * 100) / 100;
  const isNegative = value < 0 && rounded > 0;
  const formatted = formatLocaleNumber(value, locale, omitWholeDecimals);
  return isNegative ? `-${formatted}` : formatted;
}

export function formatTooltipAmount(
  amount: number,
  currencyCode: string,
  locale?: string,
): string {
  const code = currencyCode.trim().toUpperCase();
  const formatted = formatSignedLocaleNumber(amount, locale, true);
  if (!code) return formatted;
  return formatted.startsWith("-")
    ? `-${code} ${formatted.slice(1)}`
    : `${code} ${formatted}`;
}

export function formatTooltipAmounts(
  amounts: number[],
  currencyCode: string,
  locale?: string,
): string {
  if (amounts.length === 0) return "";
  if (amounts.length === 1) {
    return formatTooltipAmount(amounts[0], currencyCode, locale);
  }

  const first = formatTooltipAmount(amounts[0], currencyCode, locale);
  const secondText = formatSignedLocaleNumber(amounts[1], locale, true);
  return `${first} – ${secondText}`;
}

export function formatConvertedAmount(
  amount: number,
  exchangeRate: number,
  targetCurrency: string,
): string {
  const converted = amount * exchangeRate;
  const code = targetCurrency.trim().toUpperCase();
  const formatted = formatNumber(converted);
  return converted < 0 ? `-${code} ${formatted}` : `${code} ${formatted}`;
}

export function formatConvertedAmounts(
  amounts: number[],
  exchangeRate: number,
  targetCurrency: string,
): string {
  if (amounts.length === 0) return "";
  if (amounts.length === 1) {
    return formatConvertedAmount(amounts[0], exchangeRate, targetCurrency);
  }

  const first = formatConvertedAmount(amounts[0], exchangeRate, targetCurrency);
  const secondValue = amounts[1] * exchangeRate;
  const secondFormatted =
    secondValue < 0
      ? `-${formatNumber(secondValue)}`
      : formatNumber(secondValue);
  return `${first} – ${secondFormatted}`;
}
