import { afterEach, describe, expect, it } from "vitest";
import { detectSiteCurrency } from "../siteDetector";

function resetDocument(html: string, lang = ""): void {
  document.documentElement.innerHTML = html;
  if (lang) {
    document.documentElement.setAttribute("lang", lang);
  } else {
    document.documentElement.removeAttribute("lang");
  }
  document.documentElement.removeAttribute("data-currency");
  document.body?.removeAttribute("data-currency");
}

describe("detectSiteCurrency", () => {
  afterEach(() => {
    resetDocument("<head></head><body></body>");
  });

  it("prioritizes Tier 1 JSON-LD and meta priceCurrency over .com TLD and en-US lang", () => {
    resetDocument(
      `
      <head>
        <meta property="product:price:currency" content="CAD" />
        <script type="application/ld+json">
          {"@type": "Product", "offers": {"priceCurrency": "CAD", "price": "49.99"}}
        </script>
      </head>
      <body><p>$49.99</p></body>
      `,
      "en-US",
    );

    const result = detectSiteCurrency(
      document,
      new URL("https://shop.example.com/item"),
      "USD",
    );
    expect(result.currency).toBe("CAD");
    expect(result.source).toBe("metadata");
    expect(result.highConfidence).toBe(true);
    expect(result.reason).toContain("CAD");
  });

  it("detects currency from URL parameters, locale segments, and subdomains", () => {
    resetDocument("<head></head><body><p>$29.00</p></body>");

    const fromQuery = detectSiteCurrency(
      document,
      new URL("https://example.com/store?currency=AUD"),
      "USD",
    );
    expect(fromQuery.currency).toBe("AUD");
    expect(fromQuery.source).toBe("url");

    const fromLocale = detectSiteCurrency(
      document,
      new URL("https://www.apple.com/en-ca/shop"),
      "USD",
    );
    expect(fromLocale.currency).toBe("CAD");
    expect(fromLocale.source).toBe("url");

    const fromSubdomain = detectSiteCurrency(
      document,
      new URL("https://au.store.com/products"),
      "USD",
    );
    expect(fromSubdomain.currency).toBe("AUD");
    expect(fromSubdomain.source).toBe("url");
  });

  it("maps ccTLDs accurately including .lk, .sg, .co.uk, .co.jp, and Eurozone", () => {
    resetDocument("<head></head><body><p>Price</p></body>");

    expect(
      detectSiteCurrency(document, new URL("https://daraz.lk/item"), "USD")
        .currency,
    ).toBe("LKR");
    expect(
      detectSiteCurrency(document, new URL("https://shop.com.sg/item"), "USD")
        .currency,
    ).toBe("SGD");
    expect(
      detectSiteCurrency(document, new URL("https://amazon.co.uk/item"), "USD")
        .currency,
    ).toBe("GBP");
    expect(
      detectSiteCurrency(document, new URL("https://amazon.co.jp/item"), "USD")
        .currency,
    ).toBe("JPY");
    expect(
      detectSiteCurrency(document, new URL("https://shop.de/item"), "USD")
        .currency,
    ).toBe("EUR");
  });

  it("detects unambiguous visible page symbols while ignoring script noise and English stop-words", () => {
    resetDocument(
      `
      <head>
        <script>window.__DATA__ = {"currency": "JPY", "price": "€999"};</script>
      </head>
      <body>
        <h1>TOP 10 DEALS — ALL 5 ITEMS — TRY 3 FREE</h1>
        <p>SKU 400 QTY 2 BOX 12</p>
        <p>Total: CA$49.00 and shipping CA$5.00</p>
      </body>
      `,
      "en-US",
    );

    const result = detectSiteCurrency(
      document,
      new URL("https://example.com/deals"),
      "USD",
    );
    expect(result.currency).toBe("CAD");
    expect(result.source).toBe("page");
  });

  it("ignores English stop-word ISO codes when no higher-tier signal exists", () => {
    resetDocument(
      `
      <head></head>
      <body>
        <p>TOP 10 picks for ALL 5 days — TRY 3 samples</p>
      </body>
      `,
    );

    const result = detectSiteCurrency(
      document,
      new URL("https://example.com/blog"),
      "USD",
    );
    expect(result.currency).toBe("USD");
    expect(result.source).toBe("fallback");
  });

  it("detects INR on nike.com/in/ from standalone country path and ₹ prices", () => {
    resetDocument(
      `
      <head></head>
      <body>
        <div>MRP : ₹ 12 795.00</div>
      </body>
      `,
      "en-US",
    );

    const result = detectSiteCurrency(
      document,
      new URL("https://www.nike.com/in/t/air-force-1-07-shoes"),
      "USD",
    );
    expect(result.currency).toBe("INR");
    expect(result.highConfidence).toBe(false);
  });

  it("ignores ambiguous two-letter path segments like /id/ and /my/", () => {
    resetDocument("<head></head><body><p>Item details</p></body>");

    expect(
      detectSiteCurrency(
        document,
        new URL("https://example.com/id/12345"),
        "USD",
      ).currency,
    ).toBe("USD");
    expect(
      detectSiteCurrency(
        document,
        new URL("https://example.com/my/orders"),
        "USD",
      ).currency,
    ).toBe("USD");
  });

  it("detects CAD on walmart.ca even with en-US lang and incidental USD mentions", () => {
    resetDocument(
      `
      <head></head>
      <body>
        <div>$29.97</div>
        <p>Compare with USD 10 shipping credit</p>
      </body>
      `,
      "en-US",
    );

    const result = detectSiteCurrency(
      document,
      new URL("https://www.walmart.ca/"),
      "USD",
    );
    expect(result.currency).toBe("CAD");
    expect(result.source).toBe("domain");
    expect(result.highConfidence).toBe(true);
  });
});
