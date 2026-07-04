import { describe, expect, it } from "vitest";
import {
  buildCurrencyList,
  computeRate,
  getCurrencySymbol,
} from "../currencies";

describe("shared currency helpers", () => {
  const sampleRates = {
    USD: 1,
    EUR: 0.92,
    LKR: 300,
    INVALID_ZERO: 0,
    INVALID_NEG: -5,
  };

  it("computes cross-currency rates accurately", () => {
    expect(computeRate(sampleRates, "USD", "LKR")).toBe(300);
    expect(computeRate(sampleRates, "EUR", "LKR")).toBeCloseTo(300 / 0.92);
    expect(computeRate(sampleRates, "usd", "usd")).toBe(1);
  });

  it("returns null instead of fabricating 1:1 when currencies are missing or invalid", () => {
    expect(computeRate(sampleRates, "USD", "ZZZ")).toBeNull();
    expect(computeRate(sampleRates, "ZZZ", "LKR")).toBeNull();
    expect(computeRate(sampleRates, "USD", "INVALID_ZERO")).toBeNull();
    expect(computeRate(sampleRates, "USD", "INVALID_NEG")).toBeNull();
    expect(computeRate({}, "USD", "LKR")).toBeNull();
  });

  it("resolves currency symbols safely via Intl", () => {
    expect(getCurrencySymbol("USD")).toBe("$");
    expect(getCurrencySymbol("EUR")).toBe("€");
    expect(getCurrencySymbol("NOT_A_CODE")).toBe("NOT_A_CODE");
  });

  it("builds sorted 3-letter ISO currency list with metadata", () => {
    const list = buildCurrencyList(["usd", "LKR", "eur", "INVALID"]);
    expect(list.map((c) => c.code)).toEqual(["EUR", "LKR", "USD"]);
    expect(list.find((c) => c.code === "USD")?.symbol).toBe("$");
    expect(list.find((c) => c.code === "LKR")?.name).toMatch(/Rupee/i);
  });
});
