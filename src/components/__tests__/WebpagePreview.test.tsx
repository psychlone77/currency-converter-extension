import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../../shared/storage";
import { WebpagePreview } from "../WebpagePreview";

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

describe("WebpagePreview", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("shows www.example.uk for non-UK target currencies and www.example.us when GBP is selected", () => {
    act(() => {
      root.render(
        <WebpagePreview
          settings={{
            ...DEFAULT_SETTINGS,
            targetCurrency: "LKR",
            displayMode: "tooltip",
          }}
          rates={{ USD: 1, GBP: 0.79, LKR: 300 }}
        />,
      );
    });

    expect(
      container.querySelector("[data-preview-url]")?.getAttribute(
        "data-preview-url",
      ),
    ).toBe("www.example.uk");
    expect(container.textContent).toContain("£49.00");

    act(() => {
      root.render(
        <WebpagePreview
          settings={{
            ...DEFAULT_SETTINGS,
            targetCurrency: "GBP",
            displayMode: "tooltip",
          }}
          rates={{ USD: 1, GBP: 0.79, LKR: 300 }}
        />,
      );
    });

    expect(
      container.querySelector("[data-preview-url]")?.getAttribute(
        "data-preview-url",
      ),
    ).toBe("www.example.us");
    expect(container.textContent).toContain("$49.00");
  });

  it("pauses cursor hover animation while hovered and resumes when mouse leaves", () => {
    act(() => {
      root.render(
        <WebpagePreview
          settings={{
            ...DEFAULT_SETTINGS,
            targetCurrency: "USD",
            displayMode: "replace",
            showHoverTooltip: true,
          }}
          rates={{ USD: 1, GBP: 0.8 }}
        />,
      );
    });

    expect(container.querySelector('[data-demo-cursor="1"]')).not.toBeNull();
    expect(container.querySelector(".demo-tooltip-anim")).not.toBeNull();
    expect(container.textContent).toContain("GBP 49");

    const frame = container.querySelector('[data-preview-frame="1"]')!;
    act(() => {
      frame.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    });

    expect(container.querySelector('[data-demo-cursor="1"]')).toBeNull();
    expect(container.querySelector(".demo-tooltip-anim")).toBeNull();

    act(() => {
      frame.dispatchEvent(new MouseEvent("mouseout", { bubbles: true }));
    });

    expect(container.querySelector('[data-demo-cursor="1"]')).not.toBeNull();
    expect(container.querySelector(".demo-tooltip-anim")).not.toBeNull();
  });

  it("does not play cursor hover animation when tooltips are disabled", () => {
    act(() => {
      root.render(
        <WebpagePreview
          settings={{
            ...DEFAULT_SETTINGS,
            targetCurrency: "USD",
            displayMode: "replace",
            showHoverTooltip: false,
          }}
          rates={{ USD: 1, GBP: 0.8 }}
        />,
      );
    });

    expect(container.querySelector('[data-demo-cursor="1"]')).toBeNull();
    expect(container.querySelector(".demo-tooltip-anim")).toBeNull();
  });
});
