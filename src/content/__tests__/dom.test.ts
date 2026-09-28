import { afterEach, describe, expect, it } from "vitest";
import {
  convertSubtree,
  getActiveConversionCount,
  revertAllConversions,
  type ConversionConfig,
} from "../dom";
import { buildMultiTokenCurrencyRegex } from "../parser";

function createConfig(
  overrides: Partial<ConversionConfig> = {},
): ConversionConfig {
  const matchTokens = overrides.matchTokens ?? ["$"];
  return {
    exchangeRate: 300,
    initialCurrency: "USD",
    targetCurrency: "LKR",
    displayMode: "replace",
    matchTokens,
    currencyRegex: buildMultiTokenCurrencyRegex(matchTokens, true),
    splitElementPrices: true,
    showHoverTooltip: true,
    customTooltip: true,
    ...overrides,
  };
}

describe("DOM conversion & lossless revert", () => {
  afterEach(() => {
    revertAllConversions();
    document.body.innerHTML = "";
  });

  it("converts multiple prices in a single text node and reverts losslessly", () => {
    document.body.innerHTML =
      "<p>Subtotal is $10.00, shipping is $5.50, total $15.50.</p>";
    const originalHTML = document.body.innerHTML;

    const converted = convertSubtree(document.body, createConfig());
    expect(converted).toBe(1);

    const spans = document.querySelectorAll('[data-exchangeit="1"]');
    expect(spans).toHaveLength(3);
    expect(spans[0].textContent).toBe("LKR 3,000.00");
    expect(spans[0].getAttribute("data-exchangeit-original")).toBe("$10.00");
    expect(spans[0].getAttribute("data-exchangeit-tooltip-value")).toBe(
      "USD 10",
    );
    expect(spans[1].textContent).toBe("LKR 1,650.00");
    expect(spans[2].textContent).toBe("LKR 4,650.00");
    expect(document.querySelector("p")?.textContent).toBe(
      "Subtotal is LKR 3,000.00, shipping is LKR 1,650.00, total LKR 4,650.00.",
    );

    // Re-running is idempotent
    expect(convertSubtree(document.body, createConfig())).toBe(0);

    revertAllConversions();
    expect(getActiveConversionCount()).toBe(0);
    expect(document.body.innerHTML).toBe(originalHTML);
  });

  it("converts split-element prices and restores original child elements on revert", () => {
    document.body.innerHTML = `
      <div id="hello" class="price">
        <span>$</span>
        <span>25</span>
        <span>.</span>
        <span>00</span>
      </div>
    `;
    const originalHTML = document.body.innerHTML;

    const converted = convertSubtree(document.body, createConfig());
    expect(converted).toBe(1);

    const container = document.getElementById("hello")!;
    expect(container.textContent).toBe("LKR 7,500.00");
    expect(container.querySelector('[data-exchangeit-split="1"]')).not.toBeNull();

    revertAllConversions();
    expect(document.body.innerHTML).toBe(originalHTML);
  });

  it("handles Amazon-style offscreen + aria-hidden split price cleanly", () => {
    document.body.innerHTML = `
      <span class="a-price">
        <span class="a-offscreen">$19.99</span>
        <span aria-hidden="true"><span>$</span><span>19</span><span>.</span><span>99</span></span>
      </span>
    `;
    const originalHTML = document.body.innerHTML;

    convertSubtree(document.body, createConfig());
    const spans = document.querySelectorAll('[data-exchangeit="1"]');
    expect(spans).toHaveLength(2);
    expect(spans[0].textContent).toBe("LKR 5,997.00");
    expect(spans[1].textContent).toBe("LKR 5,997.00");

    revertAllConversions();
    expect(document.body.innerHTML).toBe(originalHTML);
  });

  it("excludes script, style, input, textarea, code, pre, and contenteditable", () => {
    document.body.innerHTML = `
      <script>const p = "$10.00";</script>
      <style>/* $10.00 */</style>
      <input value="$10.00" />
      <textarea>$10.00</textarea>
      <code>$10.00</code>
      <pre>$10.00</pre>
      <div contenteditable="true">Edit $10.00</div>
      <p>Visible $10.00</p>
    `;

    const converted = convertSubtree(document.body, createConfig());
    expect(converted).toBe(1);
    const spans = document.querySelectorAll('[data-exchangeit="1"]');
    expect(spans).toHaveLength(1);
    expect(spans[0].textContent).toBe("LKR 3,000.00");
  });

  it("omits tooltip attribute when showHoverTooltip is disabled", () => {
    document.body.innerHTML = "<p>$10.00</p>";
    convertSubtree(
      document.body,
      createConfig({ showHoverTooltip: false }),
    );
    const span = document.querySelector('[data-exchangeit="1"]')!;
    expect(span.getAttribute("data-exchangeit-tooltip-value")).toBeNull();
    expect(span.getAttribute("title")).toBeNull();
    expect(span.getAttribute("data-exchangeit-original")).toBe("$10.00");
  });

  it("converts price ranges in text nodes and reverts losslessly", () => {
    document.body.innerHTML = "<p>Options from $10 - $25 available.</p>";
    const originalHTML = document.body.innerHTML;

    convertSubtree(document.body, createConfig());
    const span = document.querySelector('[data-exchangeit="1"]')!;
    expect(span.textContent).toBe("LKR 3,000.00 – 7,500.00");
    expect(span.getAttribute("data-exchangeit-original")).toBe("$10 - $25");

    revertAllConversions();
    expect(document.body.innerHTML).toBe(originalHTML);
  });

  it("converts adjacent split-sibling INR prices while preserving surrounding label text and reverts losslessly", () => {
    document.body.innerHTML = `
      <div id="nike-card"><span>MRP : </span><span>₹</span><span>12 795.00</span></div>
      <p id="inline-split">The total amount is <span class="currency">₹</span> <span class="amount">1,07,995.00</span>.</p>
    `;
    const originalHTML = document.body.innerHTML;

    const inrConfig = createConfig({
      exchangeRate: 3.5,
      initialCurrency: "INR",
      targetCurrency: "LKR",
      matchTokens: ["₹", "Rs.", "Rs", "INR"],
      currencyRegex: buildMultiTokenCurrencyRegex(
        ["₹", "Rs.", "Rs", "INR"],
        true,
      ),
    });

    const converted = convertSubtree(document.body, inrConfig);
    expect(converted).toBe(2);

    expect(document.getElementById("nike-card")?.textContent).toBe(
      "MRP : LKR 44,782.50",
    );
    expect(document.getElementById("inline-split")?.textContent).toBe(
      "The total amount is LKR 377,982.50.",
    );

    revertAllConversions();
    expect(document.body.innerHTML).toBe(originalHTML);
  });

  it("converts Walmart.ca price markup cleanly and reverts losslessly", () => {
    document.body.innerHTML =
      '<div><div data-automation-id="product-price" class="flex flex-wrap justify-start items-center lh-title mb1-m"><div class="mr1 mr2-xl b black lh-copy f5 f4-l" aria-hidden="true">$29.97</div><span class="ld_Ec">current price $29.97</span></div></div>';
    const originalHTML = document.body.innerHTML;

    const cadConfig = createConfig({
      exchangeRate: 215,
      initialCurrency: "CAD",
      targetCurrency: "LKR",
      matchTokens: ["CAD$", "CDN$", "CA$", "C$", "$", "CAD"],
      currencyRegex: buildMultiTokenCurrencyRegex(
        ["CAD$", "CDN$", "CA$", "C$", "$", "CAD"],
        true,
      ),
    });

    const converted = convertSubtree(document.body, cadConfig);
    expect(converted).toBe(2);
    const spans = document.querySelectorAll('[data-exchangeit="1"]');
    expect(spans).toHaveLength(2);
    expect(spans[0].textContent).toBe("LKR 6,443.55");
    expect(spans[1].textContent).toBe("LKR 6,443.55");

    revertAllConversions();
    expect(document.body.innerHTML).toBe(originalHTML);
  });

  it("keeps original price underlined and puts converted amount in tooltip when displayMode is tooltip", () => {
    document.body.innerHTML = `
      <p id="plain">Price is $29.97 today.</p>
      <div id="split"><span>$</span><span>25</span><span>.</span><span>00</span></div>
      <div id="slice"><span>MRP : </span><span>₹</span><span>12 795.00</span></div>
    `;
    const originalHTML = document.body.innerHTML;

    convertSubtree(
      document.getElementById("plain")!,
      createConfig({ displayMode: "tooltip" }),
    );
    const plainSpan = document
      .getElementById("plain")!
      .querySelector('[data-exchangeit="1"]')!;
    expect(plainSpan.textContent).toBe("$29.97");
    expect(plainSpan.getAttribute("data-exchangeit-tooltip-value")).toBe(
      "LKR 8,991",
    );

    convertSubtree(
      document.getElementById("split")!,
      createConfig({ displayMode: "tooltip" }),
    );
    const splitSpan = document
      .getElementById("split")!
      .querySelector('[data-exchangeit="1"]')!;
    expect(splitSpan.querySelectorAll("span")).toHaveLength(4);
    expect(splitSpan.textContent).toBe("$25.00");
    expect(splitSpan.getAttribute("data-exchangeit-tooltip-value")).toBe(
      "LKR 7,500",
    );

    convertSubtree(
      document.getElementById("slice")!,
      createConfig({
        exchangeRate: 3.5,
        initialCurrency: "INR",
        targetCurrency: "LKR",
        displayMode: "tooltip",
        matchTokens: ["₹", "INR"],
        currencyRegex: buildMultiTokenCurrencyRegex(["₹", "INR"], true),
      }),
    );
    const sliceWrapper = document
      .getElementById("slice")!
      .querySelector('[data-exchangeit="1"]')!;
    expect(document.getElementById("slice")!.textContent).toBe(
      "MRP : ₹12 795.00",
    );
    expect(sliceWrapper.querySelectorAll("span")).toHaveLength(2);
    expect(sliceWrapper.getAttribute("data-exchangeit-tooltip-value")).toBe(
      "LKR 44,782.50",
    );

    revertAllConversions();
    expect(document.body.innerHTML).toBe(originalHTML);
  });

  it("falls back to native title attribute when customTooltip is disabled", () => {
    document.body.innerHTML =
      '<p id="rep">$10.00</p><p id="ul">$20.00</p>';
    const originalHTML = document.body.innerHTML;

    convertSubtree(
      document.getElementById("rep")!,
      createConfig({ displayMode: "replace", customTooltip: false }),
    );
    const repSpan = document
      .getElementById("rep")!
      .querySelector('[data-exchangeit="1"]')!;
    expect(repSpan.getAttribute("data-exchangeit-tooltip-value")).toBeNull();
    expect(repSpan.getAttribute("title")).toBe("USD 10");

    convertSubtree(
      document.getElementById("ul")!,
      createConfig({ displayMode: "tooltip", customTooltip: false }),
    );
    const ulSpan = document
      .getElementById("ul")!
      .querySelector('[data-exchangeit="1"]')!;
    expect(ulSpan.getAttribute("data-exchangeit-tooltip-value")).toBeNull();
    expect(ulSpan.getAttribute("title")).toBe("LKR 6,000");

    revertAllConversions();
    expect(document.body.innerHTML).toBe(originalHTML);
  });

  it("formats ungrouped source prices with ISO code and grouping in tooltip", () => {
    document.body.innerHTML = "<p>Total A$12995</p>";

    convertSubtree(
      document.body,
      createConfig({
        initialCurrency: "AUD",
        targetCurrency: "LKR",
        exchangeRate: 200,
        matchTokens: ["A$", "AUD$", "$", "AUD"],
        currencyRegex: buildMultiTokenCurrencyRegex(
          ["A$", "AUD$", "$", "AUD"],
          true,
        ),
      }),
    );

    const span = document.querySelector('[data-exchangeit="1"]')!;
    expect(span.getAttribute("data-exchangeit-original")).toBe("A$12995");
    expect(span.getAttribute("data-exchangeit-tooltip-value")).toBe(
      "AUD 12,995",
    );
  });

  it("treats superscript and fractional cents elements as decimals instead of concatenating integers", () => {
    document.body.innerHTML = `<p data-testid="product-card-tile-price" class="sc-eDvSVe fRYjbz product-price small"> <sup>$</sup>129<sup>95</sup></p>`;
    const originalTileHTML = document.body.innerHTML;

    const audConfig = createConfig({
      initialCurrency: "AUD",
      targetCurrency: "LKR",
      exchangeRate: 200,
    });
    expect(convertSubtree(document.body, audConfig)).toBe(1);

    const tileSpan = document.querySelector('[data-exchangeit="1"]')!;
    expect(tileSpan.textContent).toBe("LKR 25,990.00");
    expect(tileSpan.getAttribute("data-exchangeit-tooltip-value")).toBe(
      "AUD 129.95",
    );

    revertAllConversions();
    expect(document.body.innerHTML).toBe(originalTileHTML);

    document.body.innerHTML = `
      <p id="single-sup">$129<sup>95</sup></p>
      <p id="dot-inside"><sup>$</sup>129<sup>.95</sup></p>
      <p id="dot-before"><sup>$</sup>129.<sup>95</sup></p>
      <p id="us-grouped"><sup>$</sup>1,299<sup>95</sup></p>
      <p id="eu-grouped"><sup>€</sup>1.299<sup>95</sup></p>
      <p id="inline-slice">Now <sup>$</sup>129<sup>95</sup> each</p>
      <p id="class-cents"><span>$</span><span>129</span><span class="price-cents">95</span></p>
    `;

    convertSubtree(
      document.getElementById("single-sup")!,
      createConfig({ exchangeRate: 200, initialCurrency: "AUD" }),
    );
    expect(document.getElementById("single-sup")!.textContent).toBe(
      "LKR 25,990.00",
    );

    convertSubtree(
      document.getElementById("dot-inside")!,
      createConfig({ exchangeRate: 200, initialCurrency: "AUD" }),
    );
    expect(document.getElementById("dot-inside")!.textContent).toBe(
      "LKR 25,990.00",
    );

    convertSubtree(
      document.getElementById("dot-before")!,
      createConfig({ exchangeRate: 200, initialCurrency: "AUD" }),
    );
    expect(document.getElementById("dot-before")!.textContent).toBe(
      "LKR 25,990.00",
    );

    convertSubtree(
      document.getElementById("us-grouped")!,
      createConfig({ exchangeRate: 200, initialCurrency: "AUD" }),
    );
    expect(document.getElementById("us-grouped")!.textContent).toBe(
      "LKR 259,990.00",
    );

    convertSubtree(
      document.getElementById("eu-grouped")!,
      createConfig({
        exchangeRate: 200,
        initialCurrency: "EUR",
        matchTokens: ["€", "EUR"],
        currencyRegex: buildMultiTokenCurrencyRegex(["€", "EUR"], true),
      }),
    );
    expect(document.getElementById("eu-grouped")!.textContent).toBe(
      "LKR 259,990.00",
    );

    convertSubtree(
      document.getElementById("inline-slice")!,
      createConfig({ exchangeRate: 200, initialCurrency: "AUD" }),
    );
    expect(document.getElementById("inline-slice")!.textContent).toBe(
      "Now LKR 25,990.00 each",
    );

    convertSubtree(
      document.getElementById("class-cents")!,
      createConfig({ exchangeRate: 200, initialCurrency: "AUD" }),
    );
    expect(document.getElementById("class-cents")!.textContent).toBe(
      "LKR 25,990.00",
    );

    revertAllConversions();
  });

  it("places tooltip span inside the tightest <p> price element for target.com.au nested wrappers", () => {
    document.body.innerHTML = `<div data-testid="product-price" class="css-fzqoy4"><div class="css-1q3rhnw"><div data-testid="offer-price"><p class="css-zrneeg" font-weight="semibold" color="#000000"></p></div></div></div>`;
    const priceP = document.querySelector("p.css-zrneeg")!;
    priceP.append(
      document.createTextNode("$"),
      document.createComment(" "),
      document.createTextNode("18"),
    );
    const originalHTML = document.body.innerHTML;

    const audConfig = createConfig({
      exchangeRate: 217.12,
      initialCurrency: "AUD",
      targetCurrency: "LKR",
      displayMode: "tooltip",
      matchTokens: ["A$", "AUD$", "$", "AUD"],
      currencyRegex: buildMultiTokenCurrencyRegex(
        ["A$", "AUD$", "$", "AUD"],
        true,
      ),
    });

    expect(convertSubtree(document.body, audConfig)).toBe(1);

    const span = document.querySelector('[data-exchangeit="1"]')!;
    expect(span.parentElement?.tagName).toBe("P");
    expect(span.parentElement?.className).toBe("css-zrneeg");
    expect(span.querySelector("div, p")).toBeNull();
    expect(span.textContent).toBe("$18");
    expect(span.getAttribute("data-exchangeit-tooltip-value")).toBe(
      "LKR 3,908.16",
    );

    revertAllConversions();
    expect(document.body.innerHTML).toBe(originalHTML);
  });
});
