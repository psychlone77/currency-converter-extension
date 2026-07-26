import {
  AMBIGUOUS_ISO_WORDS,
  CCTLD_TO_CURRENCY,
  CURRENCY_ALIASES,
  EXPLICIT_SYMBOL_SIGNALS,
  REGION_TO_CURRENCY,
} from "../shared/currencySymbols";
import type { DetectionSource } from "../shared/types";
import { escapeRegExp } from "./parser";

export interface SiteDetectionResult {
  currency: string;
  source: Exclude<DetectionSource, "override" | "manual">;
  reason: string;
  confidence: number;
  highConfidence: boolean;
}

interface ScoreEntry {
  score: number;
  topWeight: number;
  topSource: Exclude<DetectionSource, "override" | "manual">;
  topReason: string;
  hasStructuralSignal: boolean;
}

const MAX_VISIBLE_TEXT_CHARS = 40_000;
const MAX_JSON_LD_SCRIPTS = 10;
const AMBIGUOUS_PATH_REGIONS = new Set([
  "ID",
  "MY",
  "IS",
  "NO",
  "AT",
  "BE",
  "IT",
  "AR",
]);
const SKIPPED_TEXT_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "TEMPLATE",
  "SVG",
]);

const KNOWN_ISO_CODES: ReadonlySet<string> = (() => {
  const codes = new Set<string>([
    ...Object.keys(CURRENCY_ALIASES),
    ...Object.values(CCTLD_TO_CURRENCY),
    ...Object.values(REGION_TO_CURRENCY),
  ]);
  try {
    const intlWithSupported = Intl as typeof Intl & {
      supportedValuesOf?: (key: string) => string[];
    };
    if (typeof intlWithSupported.supportedValuesOf === "function") {
      for (const code of intlWithSupported.supportedValuesOf("currency")) {
        codes.add(code.toUpperCase());
      }
    }
  } catch {
    // Ignore unsupported environment
  }
  return codes;
})();

function isValidIsoCode(code: string | null | undefined): code is string {
  if (!code) return false;
  const upper = code.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(upper) && KNOWN_ISO_CODES.has(upper);
}

function extractLocaleRegion(locale: string | null | undefined): string | null {
  if (!locale) return null;
  const match = locale.trim().match(/^[a-z]{2,3}[-_]([a-z]{2})(?:$|[-_@])/i);
  return match ? match[1].toUpperCase() : null;
}

function collectJsonLdCurrencies(
  value: unknown,
  found: string[],
  depth = 0,
): void {
  if (depth > 6 || value === null || value === undefined) return;

  if (Array.isArray(value)) {
    for (const item of value) {
      collectJsonLdCurrencies(item, found, depth + 1);
    }
    return;
  }

  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (
      typeof record.priceCurrency === "string" &&
      isValidIsoCode(record.priceCurrency)
    ) {
      found.push(record.priceCurrency.trim().toUpperCase());
    }
    for (const key of Object.keys(record)) {
      if (key !== "priceCurrency") {
        collectJsonLdCurrencies(record[key], found, depth + 1);
      }
    }
  }
}

function collectVisibleText(doc: Document): string {
  const root = doc.body || doc.documentElement;
  if (!root) return "";

  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const chunks: string[] = [];
  let totalChars = 0;

  let node = walker.nextNode();
  while (node && totalChars < MAX_VISIBLE_TEXT_CHARS) {
    let parent: Node | null = node.parentNode;
    let skip = false;
    while (parent && parent.nodeType === Node.ELEMENT_NODE) {
      if (SKIPPED_TEXT_TAGS.has((parent as Element).tagName)) {
        skip = true;
        break;
      }
      parent = parent.parentNode;
    }

    if (!skip && node.nodeValue) {
      const trimmed = node.nodeValue.trim();
      if (trimmed) {
        chunks.push(trimmed);
        totalChars += trimmed.length + 1;
      }
    }
    node = walker.nextNode();
  }

  return chunks.join(" ").slice(0, MAX_VISIBLE_TEXT_CHARS);
}

export function detectSiteCurrency(
  doc: Document,
  url: URL,
  fallbackCurrency: string,
): SiteDetectionResult {
  const normalizedFallback = fallbackCurrency.trim().toUpperCase() || "USD";
  const scores = new Map<string, ScoreEntry>();

  const addSignal = (
    rawCode: string | null | undefined,
    weight: number,
    source: Exclude<DetectionSource, "override" | "manual">,
    reason: string,
    isStructural: boolean,
  ) => {
    if (!isValidIsoCode(rawCode)) return;
    const code = rawCode.trim().toUpperCase();
    const existing = scores.get(code);
    if (!existing) {
      scores.set(code, {
        score: weight,
        topWeight: weight,
        topSource: source,
        topReason: reason,
        hasStructuralSignal: isStructural,
      });
      return;
    }
    existing.score += weight;
    if (isStructural) {
      existing.hasStructuralSignal = true;
    }
    if (weight > existing.topWeight) {
      existing.topWeight = weight;
      existing.topSource = source;
      existing.topReason = reason;
    }
  };

  // Tier 1: Structured commerce metadata (+10)
  const metaSelectors = [
    'meta[property="product:price:currency"]',
    'meta[property="og:price:currency"]',
    'meta[itemprop="priceCurrency"]',
    'meta[name="currency"]',
  ];
  for (const selector of metaSelectors) {
    const content = doc.querySelector(selector)?.getAttribute("content");
    if (isValidIsoCode(content)) {
      const code = content.trim().toUpperCase();
      addSignal(code, 10, "metadata", `Detected ${code} via page metadata`, true);
    }
  }

  const ldScripts = Array.from(
    doc.querySelectorAll('script[type="application/ld+json"]'),
  ).slice(0, MAX_JSON_LD_SCRIPTS);
  for (const script of ldScripts) {
    const rawJson = script.textContent?.trim();
    if (!rawJson) continue;
    try {
      const parsed: unknown = JSON.parse(rawJson);
      const found: string[] = [];
      collectJsonLdCurrencies(parsed, found);
      for (const code of new Set(found)) {
        addSignal(code, 10, "metadata", `Detected ${code} via JSON-LD metadata`, true);
      }
    } catch {
      // Ignore malformed JSON-LD
    }
  }

  const microdataNodes = Array.from(
    doc.querySelectorAll('[itemprop="priceCurrency"]'),
  ).slice(0, 10);
  for (const node of microdataNodes) {
    const val = node.getAttribute("content") || node.textContent;
    if (isValidIsoCode(val)) {
      const code = val.trim().toUpperCase();
      addSignal(code, 10, "metadata", `Detected ${code} via page metadata`, true);
    }
  }

  const rootCurrency =
    doc.documentElement?.getAttribute("data-currency") ||
    doc.body?.getAttribute("data-currency");
  if (isValidIsoCode(rootCurrency)) {
    const code = rootCurrency.trim().toUpperCase();
    addSignal(code, 10, "metadata", `Detected ${code} via page metadata`, true);
  }

  // Tier 2: URL query params (+8), URL locale/subdomain (+7), ccTLD (+6), html lang (+3 / +1 for US)
  for (const paramKey of ["currency", "curr", "cc"]) {
    const val = url.searchParams.get(paramKey);
    if (isValidIsoCode(val)) {
      const code = val.trim().toUpperCase();
      addSignal(code, 8, "url", `Detected ${code} via URL parameter`, true);
    }
  }

  const pathLocaleMatches = Array.from(
    url.pathname.matchAll(/(?:^|\/)[a-z]{2}[-_]([a-z]{2})(?=\/|$)/gi),
  );
  for (const match of pathLocaleMatches) {
    const region = match[1].toUpperCase();
    const mapped = REGION_TO_CURRENCY[region];
    if (mapped) {
      addSignal(mapped, 7, "url", `Detected ${mapped} via URL locale`, true);
    }
  }

  const firstPathSegment = url.pathname.split("/").filter(Boolean)[0];
  if (firstPathSegment && /^[a-z]{2}$/i.test(firstPathSegment)) {
    const region = firstPathSegment.toUpperCase();
    const mapped = !AMBIGUOUS_PATH_REGIONS.has(region)
      ? REGION_TO_CURRENCY[region]
      : undefined;
    if (mapped) {
      addSignal(
        mapped,
        5,
        "url",
        `Detected ${mapped} via /${firstPathSegment.toLowerCase()}/ path`,
        true,
      );
    }
  }

  const hostParts = url.hostname.toLowerCase().split(".").filter(Boolean);
  if (hostParts.length >= 3) {
    const sub = hostParts[0];
    if (sub.length === 2 && sub !== "ww") {
      const mapped = REGION_TO_CURRENCY[sub.toUpperCase()];
      if (mapped) {
        addSignal(mapped, 7, "url", `Detected ${mapped} via URL subdomain`, true);
      }
    }
  }

  if (hostParts.length >= 2 && !/^\d+$/.test(hostParts[hostParts.length - 1])) {
    const tld = hostParts[hostParts.length - 1];
    const mapped = CCTLD_TO_CURRENCY[tld];
    if (mapped) {
      addSignal(mapped, 8, "domain", `Detected ${mapped} via .${tld} domain`, true);
    }
  }

  const htmlLangRegion = extractLocaleRegion(
    doc.documentElement?.getAttribute("lang"),
  );
  if (htmlLangRegion && REGION_TO_CURRENCY[htmlLangRegion]) {
    const mapped = REGION_TO_CURRENCY[htmlLangRegion];
    const weight = htmlLangRegion === "US" ? 1 : 3;
    addSignal(mapped, weight, "locale", `Detected ${mapped} via page locale`, false);
  }

  const ogLocaleRegion = extractLocaleRegion(
    doc.querySelector('meta[property="og:locale"]')?.getAttribute("content"),
  );
  if (ogLocaleRegion && REGION_TO_CURRENCY[ogLocaleRegion]) {
    const mapped = REGION_TO_CURRENCY[ogLocaleRegion];
    const weight = ogLocaleRegion === "US" ? 1 : 3;
    addSignal(mapped, weight, "locale", `Detected ${mapped} via page locale`, false);
  }

  // Tier 3: Visible text signals (unambiguous symbols & ISO codes next to digits)
  const visibleText = collectVisibleText(doc);
  if (visibleText) {
    for (const { token, currency } of EXPLICIT_SYMBOL_SIGNALS) {
      const escaped = escapeRegExp(token);
      const boundaryStart = /^[A-Za-z]/.test(token) ? "(?<![A-Za-z0-9])" : "";
      const boundaryEnd = /[A-Za-z]$/.test(token) ? "(?![A-Za-z0-9])" : "";
      const pattern = new RegExp(
        `${boundaryStart}${escaped}[ \\t\\u00A0\\u2009\\u202F]{0,2}-?\\d|\\d[ \\t\\u00A0\\u2009\\u202F]{0,2}${escaped}${boundaryEnd}`,
        "g",
      );
      const matches = visibleText.match(pattern);
      if (matches && matches.length > 0) {
        const weight = Math.min(8, 3 + matches.length);
        addSignal(
          currency,
          weight,
          "page",
          `Detected ${currency} via page symbols`,
          false,
        );
      }
    }

    const isoPattern =
      /(?<![A-Za-z0-9])([A-Z]{3})[\s\u00A0]?-?\d|\d(?:[.,]\d+)?[\s\u00A0]?([A-Z]{3})(?![A-Za-z0-9])/g;
    const isoCounts = new Map<string, number>();
    for (const match of visibleText.matchAll(isoPattern)) {
      const code = match[1] || match[2];
      if (!code || !isValidIsoCode(code)) continue;
      const hasHigherSignal = scores.get(code)?.hasStructuralSignal ?? false;
      if (AMBIGUOUS_ISO_WORDS.has(code) && !hasHigherSignal) {
        continue;
      }
      isoCounts.set(code, (isoCounts.get(code) ?? 0) + 1);
    }

    for (const [code, count] of isoCounts.entries()) {
      const weight = Math.min(6, 2 + count);
      addSignal(code, weight, "page", `Detected ${code} via page text`, false);
    }
  }

  // Pick winning currency if confidence meets threshold
  let winner: { code: string; entry: ScoreEntry } | null = null;
  for (const [code, entry] of scores.entries()) {
    if (
      !winner ||
      entry.score > winner.entry.score ||
      (entry.score === winner.entry.score &&
        entry.topWeight > winner.entry.topWeight)
    ) {
      winner = { code, entry };
    }
  }

  if (winner && winner.entry.score >= 3) {
    return {
      currency: winner.code,
      source: winner.entry.topSource,
      reason: winner.entry.topReason,
      confidence: winner.entry.score,
      highConfidence: winner.entry.topWeight >= 6,
    };
  }

  return {
    currency: normalizedFallback,
    source: "fallback",
    reason: `Using default ${normalizedFallback}`,
    confidence: 0,
    highConfidence: false,
  };
}
