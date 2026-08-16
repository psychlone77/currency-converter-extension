import { describe, expect, it } from "vitest";
import {
  buildCurrencyRegex,
  buildMultiTokenCurrencyRegex,
  formatConvertedAmount,
  formatConvertedAmounts,
  formatSignedLocaleNumber,
  formatTooltipAmount,
  formatTooltipAmounts,
  parseNumericAmount,
  parsePriceMatch,
} from "../parser";

describe("buildCurrencyRegex & parseNumericAmount", () => {
  it("matches standard dollar prices and preserves trailing sentence punctuation", () => {
    const regex = buildCurrencyRegex("$");
    const text = "The price of the item is $ 25.00.";
    const matches = Array.from(text.matchAll(regex)).map((m) => m[0]);

    expect(matches).toEqual(["$ 25.00"]);
    expect(parseNumericAmount(matches[0], "$")).toBe(25);
  });

  it("handles dotted currency prefixes like Rs. without decimal corruption", () => {
    const regex = buildCurrencyRegex("Rs.");
    const text = "Total is Rs. 500 and fee is Rs. 1,250.50.";
    const matches = Array.from(text.matchAll(regex)).map((m) => m[0]);

    expect(matches).toEqual(["Rs. 500", "Rs. 1,250.50"]);
    expect(parseNumericAmount("Rs. 500", "Rs.")).toBe(500);
    expect(parseNumericAmount("Rs. 1,250.50", "Rs.")).toBe(1250.5);
  });

  it("handles European comma decimal and thousands dot formats", () => {
    const eurRegex = buildCurrencyRegex("EUR");
    expect("EUR 12,50".match(eurRegex)).toEqual(["EUR 12,50"]);
    expect(parseNumericAmount("EUR 12,50", "EUR")).toBe(12.5);

    const euroSymbolRegex = buildCurrencyRegex("€");
    expect("€1.234,56".match(euroSymbolRegex)).toEqual(["€1.234,56"]);
    expect(parseNumericAmount("€1.234,56", "€")).toBe(1234.56);
  });

  it("handles negative, zero, large numbers, and suffix placement", () => {
    const dollarRegex = buildCurrencyRegex("$");
    expect("$ 0.00".match(dollarRegex)).toEqual(["$ 0.00"]);
    expect(parseNumericAmount("$ 0.00", "$")).toBe(0);

    expect("$ -25.00".match(dollarRegex)).toEqual(["$ -25.00"]);
    expect(parseNumericAmount("$ -25.00", "$")).toBe(-25);

    expect("-$25.00".match(dollarRegex)).toEqual(["-$25.00"]);
    expect(parseNumericAmount("-$25.00", "$")).toBe(-25);

    expect("$ 1234567890.1234567890".match(dollarRegex)).toEqual([
      "$ 1234567890.1234567890",
    ]);

    expect("25.00 $".match(dollarRegex)).toEqual(["25.00 $"]);
    expect(parseNumericAmount("25.00 $", "$")).toBe(25);
  });

  it("does not match bare symbols or alphanumeric non-price tokens", () => {
    const dollarRegex = buildCurrencyRegex("$");
    expect('This has "$" and $ alone.'.match(dollarRegex)).toBeNull();
    expect("CSS variable $100px is ignored".match(dollarRegex)).toBeNull();

    const text = "The price is $ $25.00.";
    expect(text.match(dollarRegex)).toEqual(["$25.00"]);
  });

  it("supports GBP, JPY, and letter codes without partial word matches", () => {
    expect("GBP £30.99".match(buildCurrencyRegex("£"))).toEqual(["£30.99"]);
    expect("JPY ¥10,000".match(buildCurrencyRegex("¥"))).toEqual(["¥10,000"]);
    expect(parseNumericAmount("¥10,000", "¥")).toBe(10000);

    const usdRegex = buildCurrencyRegex("USD");
    expect("USD 100 and 200 USD and MYUSD 50".match(usdRegex)).toEqual([
      "USD 100",
      "200 USD",
    ]);
  });

  it("formats converted values cleanly including negatives", () => {
    expect(formatConvertedAmount(25, 300, "LKR")).toBe("LKR 7,500.00");
    expect(formatConvertedAmount(-25, 300, "LKR")).toBe("-LKR 7,500.00");
    expect(formatConvertedAmounts([10, 25], 300, "LKR")).toBe(
      "LKR 3,000.00 – 7,500.00",
    );
  });

  it("matches multi-token currency aliases and price ranges", () => {
    const cadRegex = buildMultiTokenCurrencyRegex(
      ["CAD$", "CA$", "C$", "$", "CAD"],
      true,
    );
    const text = "From CA$10 - CA$25 or $10–25 and 50 - 75 CAD.";
    const matches = Array.from(text.matchAll(cadRegex)).map((m) => m[0]);

    expect(matches).toEqual(["CA$10 - CA$25", "$10–25", "50 - 75 CAD"]);
    expect(parsePriceMatch("CA$10 - CA$25", ["CA$", "$", "CAD"])).toEqual([
      10,
      25,
    ]);
    expect(parsePriceMatch("$10–25", ["$"])).toEqual([10, 25]);
    expect(parsePriceMatch("50 - 75 CAD", ["CAD"])).toEqual([50, 75]);
  });

  it("protects ambiguous English-word ISO codes unless explicitly allowed", () => {
    const guarded = buildMultiTokenCurrencyRegex(["₺", "TL", "TRY"], false);
    expect("TRY 3 free trials and ₺25.00".match(guarded)).toEqual(["₺25.00"]);

    const allowed = buildMultiTokenCurrencyRegex(["₺", "TL", "TRY"], true);
    expect("TRY 25.00 and ₺10.00".match(allowed)).toEqual([
      "TRY 25.00",
      "₺10.00",
    ]);
  });

  it("matches Nike India space-separated thousands and Indian lakh grouping", () => {
    const inrRegex = buildMultiTokenCurrencyRegex(["₹", "Rs.", "Rs", "INR"]);
    const text =
      "MRP : ₹ 12 795.00, pair ₹\u00A010\u00A0795.00, slim ₹\u202F8\u202F695.00, pro ₹ 1,07,995.00, max ₹12,34,567";
    const matches = Array.from(text.matchAll(inrRegex)).map((m) => m[0]);

    expect(matches).toEqual([
      "₹ 12 795.00",
      "₹\u00A010\u00A0795.00",
      "₹\u202F8\u202F695.00",
      "₹ 1,07,995.00",
      "₹12,34,567",
    ]);
    expect(parsePriceMatch("₹ 12 795.00", ["₹"])).toEqual([12795]);
    expect(parsePriceMatch("₹\u202F8\u202F695.00", ["₹"])).toEqual([8695]);
    expect(parsePriceMatch("₹ 1,07,995.00", ["₹"])).toEqual([107995]);
    expect(parsePriceMatch("₹12,34,567", ["₹"])).toEqual([1234567]);

    const yearGuard = buildMultiTokenCurrencyRegex(["$"]);
    expect("$10 2026".match(yearGuard)).toEqual(["$10"]);
  });

  it("formats tooltip values with ISO codes and locale grouping without trailing .00", () => {
    expect(formatTooltipAmount(12995, "AUD", "en-US")).toBe("AUD 12,995");
    expect(formatTooltipAmount(12995, "EUR", "de-DE")).toBe("EUR 12.995");
    expect(formatTooltipAmount(129950, "INR", "en-IN")).toBe("INR 1,29,950");

    expect(formatTooltipAmount(29.97, "CAD", "en-US")).toBe("CAD 29.97");
    expect(formatTooltipAmount(12995.5, "EUR", "de-DE")).toBe("EUR 12.995,50");

    expect(formatTooltipAmount(-12995, "USD", "en-US")).toBe("-USD 12,995");
    expect(formatTooltipAmount(-0.001, "USD", "en-US")).toBe("USD 0");
    expect(formatTooltipAmounts([10, 25.5], "USD", "en-US")).toBe(
      "USD 10 – 25.50",
    );
  });

  it("formats signed locale numbers cleanly for Quick Convert and tooltips", () => {
    expect(formatSignedLocaleNumber(12995, "en-US")).toBe("12,995");
    expect(formatSignedLocaleNumber(12995, "de-DE")).toBe("12.995");
    expect(formatSignedLocaleNumber(129950, "en-IN")).toBe("1,29,950");
    expect(formatSignedLocaleNumber(29850.5, "en-US")).toBe("29,850.50");
    expect(formatSignedLocaleNumber(-12995, "en-US")).toBe("-12,995");
    expect(formatSignedLocaleNumber(-0.001, "en-US")).toBe("0");
  });
});
