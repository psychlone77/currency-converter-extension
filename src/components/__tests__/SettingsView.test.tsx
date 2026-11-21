import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildCurrencyList } from "../../shared/currencies";
import { DEFAULT_SETTINGS } from "../../shared/storage";
import { SettingsView } from "../SettingsView";

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

describe("SettingsView", () => {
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

  it("renders circular info icons with accessible explanations for every toggle", () => {
    act(() => {
      root.render(
        <SettingsView
          settings={DEFAULT_SETTINGS}
          currencies={buildCurrencyList(["USD", "GBP", "LKR"])}
          rates={{ USD: 1, GBP: 0.79, LKR: 300 }}
          onUpdate={vi.fn()}
          onBack={vi.fn()}
        />,
      );
    });

    const expected = [
      {
        label: "About Split-element prices",
        text: "Detects prices split across multiple HTML tags",
      },
      {
        label: "About Original price tooltip",
        text: "Shows the original webpage price when you hover",
      },
      {
        label: "About Custom themed tooltip",
        text: "Displays a tooltip matching the website's font and colors",
      },
    ];

    for (const item of expected) {
      const btn = container.querySelector<HTMLButtonElement>(
        `button[aria-label="${item.label}"]`,
      );
      expect(btn).not.toBeNull();
      const tipId = btn!.getAttribute("aria-describedby");
      expect(tipId).toBeTruthy();
      const tooltip = document.getElementById(tipId!);
      expect(tooltip?.getAttribute("role")).toBe("tooltip");
      expect(tooltip?.textContent).toContain(item.text);
    }
  });
});
