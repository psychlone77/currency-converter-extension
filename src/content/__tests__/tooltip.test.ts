import { afterEach, describe, expect, it, vi } from "vitest";
import {
  mountCustomTooltip,
  resolveSiteFontSize,
  resolveSiteTooltipStyle,
  unmountCustomTooltip,
  updateCustomTooltipTheme,
} from "../tooltip";

describe("Shadow-DOM custom Swiss tooltip", () => {
  afterEach(() => {
    unmountCustomTooltip();
    document.body.innerHTML = "";
    document.body.style.fontSize = "";
  });

  it("mounts isolated Shadow-DOM host with active theme", () => {
    mountCustomTooltip("light");

    const host = document.getElementById("exchangeit-tooltip-host");
    expect(host).not.toBeNull();
    expect(host?.getAttribute("data-exchangeit")).toBe("1");
    expect(host?.getAttribute("data-theme")).toBe("light");
    expect(host?.shadowRoot).not.toBeNull();

    updateCustomTooltipTheme("dark");
    expect(host?.getAttribute("data-theme")).toBe("dark");

    unmountCustomTooltip();
    expect(document.getElementById("exchangeit-tooltip-host")).toBeNull();
  });

  it("shows value on pointerover/focusin and hides on pointerout/scroll", () => {
    mountCustomTooltip("dark");

    document.body.innerHTML =
      '<span id="price" data-exchangeit="1" data-exchangeit-tooltip-value="$49.00" tabindex="0">LKR 14,700.00</span>';

    const price = document.getElementById("price")!;
    const host = document.getElementById("exchangeit-tooltip-host")!;
    const shadow = host.shadowRoot!;
    const pill = shadow.querySelector(".pill")!;
    const value = shadow.querySelector(".value")!;

    expect(shadow.querySelector(".label")).toBeNull();
    expect(shadow.querySelector(".dot")).toBeNull();
    expect(pill.getAttribute("data-visible")).toBe("0");

    price.dispatchEvent(new Event("pointerover", { bubbles: true }));
    expect(pill.getAttribute("data-visible")).toBe("1");
    expect(value.textContent).toBe("$49.00");

    price.dispatchEvent(new Event("pointerout", { bubbles: true }));
    expect(pill.getAttribute("data-visible")).toBe("0");

    price.dispatchEvent(new Event("focusin", { bubbles: true }));
    expect(pill.getAttribute("data-visible")).toBe("1");

    document.dispatchEvent(new Event("scroll", { bubbles: false }));
    expect(pill.getAttribute("data-visible")).toBe("0");
  });

  it("inherits document body font size clamped to [14px, 18px] with 15px fallback", () => {
    document.body.innerHTML = `<span id="price" data-exchangeit="1" data-exchangeit-tooltip-value="$49.00">LKR 14,700</span>`;

    // Default body font size (or happy-dom fallback) stays within [14, 18]
    const defaultSize = resolveSiteFontSize(document);
    expect(defaultSize).toBeGreaterThanOrEqual(14);
    expect(defaultSize).toBeLessThanOrEqual(18);

    // Explicit readable body font size is inherited verbatim
    document.body.style.fontSize = "17px";
    expect(resolveSiteFontSize(document)).toBe(17);
    mountCustomTooltip("light", document);
    const host = document.getElementById("exchangeit-tooltip-host")!;
    expect(host.style.getPropertyValue("--tooltip-size")).toBe("17px");

    // 10px CSS reset clamps up to 14px
    document.body.style.fontSize = "10px";
    expect(resolveSiteFontSize(document)).toBe(14);

    // Oversized body base clamps down to 18px
    document.body.style.fontSize = "24px";
    expect(resolveSiteFontSize(document)).toBe(18);

    // Hover refreshes host CSS variable dynamically
    const price = document.getElementById("price")!;
    price.dispatchEvent(new Event("pointerover", { bubbles: true }));
    expect(host.style.getPropertyValue("--tooltip-size")).toBe("18px");

    document.body.style.fontSize = "";
  });

  it("shows tooltip through overlay links that stop propagation via capture + elementsFromPoint", async () => {
    mountCustomTooltip("light");

    document.body.innerHTML = `
      <div id="card">
        <a id="overlay" href="/product">Open product</a>
        <span id="price" data-exchangeit="1" data-exchangeit-tooltip-value="AUD 129.95">LKR 25,990.00</span>
      </div>
    `;

    const card = document.getElementById("card")!;
    const overlay = document.getElementById("overlay")!;
    const price = document.getElementById("price")!;
    overlay.addEventListener("pointerover", (e) => e.stopPropagation());
    overlay.addEventListener("pointermove", (e) => e.stopPropagation());

    const origElementsFromPoint = document.elementsFromPoint;
    document.elementsFromPoint = (x: number, y: number) =>
      x >= 20 && x <= 100 && y >= 40 && y <= 60
        ? [overlay, price, card]
        : [overlay, card];

    const rafSpy = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((cb: FrameRequestCallback) => {
        cb(0);
        return 1;
      });

    try {
      const host = document.getElementById("exchangeit-tooltip-host")!;
      const pill = host.shadowRoot!.querySelector(".pill")!;
      const value = host.shadowRoot!.querySelector(".value")!;

      overlay.dispatchEvent(
        new MouseEvent("pointerover", {
          bubbles: true,
          clientX: 50,
          clientY: 50,
        }),
      );
      expect(pill.getAttribute("data-visible")).toBe("1");
      expect(value.textContent).toBe("AUD 129.95");

      overlay.dispatchEvent(
        new MouseEvent("pointermove", {
          bubbles: true,
          clientX: 160,
          clientY: 160,
        }),
      );
      expect(pill.getAttribute("data-visible")).toBe("0");
    } finally {
      rafSpy.mockRestore();
      document.elementsFromPoint = origElementsFromPoint;
    }
  });

  it("shows tooltip for pointer-events: none prices inside clickable cards via bounding rect fallback", () => {
    mountCustomTooltip("dark");

    document.body.innerHTML = `
      <a id="card" href="/item">
        <span id="price" data-exchangeit="1" data-exchangeit-tooltip-value="USD 49">LKR 14,700.00</span>
      </a>
    `;

    const card = document.getElementById("card")!;
    const price = document.getElementById("price")!;
    vi.spyOn(price, "getBoundingClientRect").mockReturnValue({
      left: 20,
      top: 40,
      right: 100,
      bottom: 60,
      width: 80,
      height: 20,
      x: 20,
      y: 40,
      toJSON: () => ({}),
    });

    const origElementsFromPoint = document.elementsFromPoint;
    document.elementsFromPoint = () => [card];

    const rafSpy = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((cb: FrameRequestCallback) => {
        cb(0);
        return 1;
      });

    try {
      const host = document.getElementById("exchangeit-tooltip-host")!;
      const pill = host.shadowRoot!.querySelector(".pill")!;
      const value = host.shadowRoot!.querySelector(".value")!;

      card.dispatchEvent(
        new MouseEvent("pointerover", {
          bubbles: true,
          clientX: 50,
          clientY: 50,
        }),
      );
      expect(pill.getAttribute("data-visible")).toBe("1");
      expect(value.textContent).toBe("USD 49");

      card.dispatchEvent(
        new MouseEvent("pointermove", {
          bubbles: true,
          clientX: 150,
          clientY: 150,
        }),
      );
      expect(pill.getAttribute("data-visible")).toBe("0");
    } finally {
      rafSpy.mockRestore();
      document.elementsFromPoint = origElementsFromPoint;
    }
  });

  it("inherits website font family and surface/ink colors with contrast fallbacks", () => {
    mountCustomTooltip("light");

    document.body.innerHTML = `
      <div id="dark-card" style="background-color: rgb(20, 24, 32);">
        <span id="card-price" style="font-family: Georgia, serif; color: rgb(248, 250, 252);" data-exchangeit="1" data-exchangeit-tooltip-value="AUD 129.95">LKR 25,990</span>
      </div>
      <div id="low-contrast-card" style="background-color: rgb(255, 255, 255);">
        <span id="low-contrast-price" style="color: rgb(204, 204, 204);" data-exchangeit="1" data-exchangeit-tooltip-value="USD 49">LKR 14,700</span>
      </div>
      <div id="hero" style="background-color: transparent;">
        <span id="hero-price" style="color: rgb(255, 255, 255); background-color: transparent;" data-exchangeit="1" data-exchangeit-tooltip-value="EUR 89">LKR 29,000</span>
      </div>
    `;

    const host = document.getElementById("exchangeit-tooltip-host")!;
    const cardPrice = document.getElementById("card-price")!;
    cardPrice.dispatchEvent(new Event("pointerover", { bubbles: true }));
    expect(host.style.getPropertyValue("--tooltip-font")).toContain("Georgia");
    expect(host.style.getPropertyValue("--bg")).toBe("rgb(20, 24, 32)");
    expect(host.style.getPropertyValue("--ink")).toBe("rgb(248, 250, 252)");
    expect(host.style.getPropertyValue("--border")).toBe(
      "rgba(248, 250, 252, 0.35)",
    );

    const lowContrastPrice = document.getElementById("low-contrast-price")!;
    const lowContrastResolved = resolveSiteTooltipStyle(
      lowContrastPrice,
      document,
    );
    expect(lowContrastResolved.bg).toBe("rgb(255, 255, 255)");
    expect(lowContrastResolved.ink).toBe("#111111");

    const heroPrice = document.getElementById("hero-price")!;
    const heroResolved = resolveSiteTooltipStyle(heroPrice, document);
    expect(heroResolved.bg).toBe("#0E0E0E");
    expect(heroResolved.ink).toBe("rgb(255, 255, 255)");
  });
});
