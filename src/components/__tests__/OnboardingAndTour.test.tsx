import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../../App";
import { buildCurrencyList } from "../../shared/currencies";
import { DEFAULT_SETTINGS } from "../../shared/storage";
import { GuidedTour } from "../GuidedTour";
import { OnboardingView } from "../OnboardingView";
import { TOUR_STEPS } from "../tourSteps";

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

async function flushMicrotasks(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("OnboardingView, GuidedTour & first-run App flow", () => {
  let container: HTMLDivElement;
  let root: Root;
  const origFetch = globalThis.fetch;

  beforeEach(() => {
    localStorage.clear();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    globalThis.fetch = vi.fn().mockResolvedValue({
      json: async () => ({
        result: "success",
        rates: { USD: 1, EUR: 0.92, GBP: 0.79, AUD: 1.54, LKR: 298.5 },
      }),
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    localStorage.clear();
    globalThis.fetch = origFetch;
  });

  it("walks through all 3 onboarding steps and updates settings live", () => {
    let currentSettings = { ...DEFAULT_SETTINGS };
    const onUpdate = vi.fn((patch) => {
      currentSettings = { ...currentSettings, ...patch };
    });
    const onComplete = vi.fn();
    const currencies = buildCurrencyList(["USD", "EUR", "GBP", "AUD", "LKR"]);

    const renderView = () => {
      act(() => {
        root.render(
          <OnboardingView
            settings={currentSettings}
            currencies={currencies}
            rates={{ USD: 1, EUR: 0.92, LKR: 298.5 }}
            onUpdate={onUpdate}
            onComplete={onComplete}
          />,
        );
      });
    };

    renderView();
    expect(container.textContent).toContain("Setup · 01 / 03");
    expect(container.textContent).toContain("Your currency");

    const eurBtn = Array.from(container.querySelectorAll("button")).find(
      (btn) => btn.textContent?.trim() === "EUR",
    )!;
    act(() => {
      eurBtn.click();
    });
    expect(onUpdate).toHaveBeenCalledWith({ targetCurrency: "EUR" });
    renderView();

    const continueBtn1 = Array.from(container.querySelectorAll("button")).find(
      (btn) => btn.textContent?.trim() === "Continue",
    )!;
    act(() => {
      continueBtn1.click();
    });

    expect(container.textContent).toContain("Setup · 02 / 03");
    expect(container.textContent).toContain("How prices appear");

    const tooltipRadio = Array.from(
      container.querySelectorAll('[role="radio"]'),
    ).find((el) => el.textContent?.includes("Underline & hover")) as HTMLElement;
    act(() => {
      tooltipRadio.click();
    });
    expect(onUpdate).toHaveBeenCalledWith({ displayMode: "tooltip" });
    renderView();

    const continueBtn2 = Array.from(container.querySelectorAll("button")).find(
      (btn) => btn.textContent?.trim() === "Continue",
    )!;
    act(() => {
      continueBtn2.click();
    });

    expect(container.textContent).toContain("Setup · 03 / 03");
    expect(container.textContent).toContain("Appearance");

    const darkRadio = Array.from(
      container.querySelectorAll('[role="radio"]'),
    ).find((el) => el.textContent?.includes("Dark")) as HTMLElement;
    act(() => {
      darkRadio.click();
    });
    expect(onUpdate).toHaveBeenCalledWith({ theme: "dark" });

    const startTourBtn = Array.from(container.querySelectorAll("button")).find(
      (btn) => btn.textContent?.trim() === "Start quick tour",
    )!;
    act(() => {
      startTourBtn.click();
    });
    expect(onComplete).toHaveBeenCalledWith(true);
  });

  it("handles GuidedTour navigation and Escape dismissal", () => {
    const onNext = vi.fn();
    const onBack = vi.fn();
    const onClose = vi.fn();

    act(() => {
      root.render(
        <GuidedTour
          steps={TOUR_STEPS}
          stepIndex={1}
          onNext={onNext}
          onBack={onBack}
          onClose={onClose}
        />,
      );
    });

    expect(container.textContent).toContain("Tour · 02 / 06");
    expect(container.textContent).toContain("Pause Site or Turn Off");

    const nextBtn = Array.from(container.querySelectorAll("button")).find(
      (btn) => btn.textContent?.trim() === "Next",
    )!;
    const backBtn = Array.from(container.querySelectorAll("button")).find(
      (btn) => btn.textContent?.trim() === "Back",
    )!;

    act(() => {
      nextBtn.click();
      backBtn.click();
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });

    expect(onNext).toHaveBeenCalledTimes(1);
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("shows onboarding on first App launch, starts tour, persists completion, and skips on subsequent launches", async () => {
    act(() => {
      root.render(<App />);
    });
    await flushMicrotasks();

    // First run enters onboarding automatically
    expect(container.textContent).toContain("Setup · 01 / 03");

    const step1Next = Array.from(container.querySelectorAll("button")).find(
      (btn) => btn.textContent?.trim() === "Continue",
    )!;
    act(() => {
      step1Next.click();
    });

    const step2Next = Array.from(container.querySelectorAll("button")).find(
      (btn) => btn.textContent?.trim() === "Continue",
    )!;
    act(() => {
      step2Next.click();
    });

    const startTourBtn = Array.from(container.querySelectorAll("button")).find(
      (btn) => btn.textContent?.trim() === "Start quick tour",
    )!;
    act(() => {
      startTourBtn.click();
    });
    await flushMicrotasks();

    // Tour starts on main screen with an active highlighted section
    expect(container.textContent).toContain("Quick Convert");
    expect(container.textContent).toContain("Tour · 01 / 05");
    const highlighted = container.querySelector('[data-tour-active="true"]');
    expect(highlighted?.getAttribute("data-tour")).toBe("header-controls");

    // Advance to the pause/global off step and verify highlight
    const tourNextBtn = Array.from(container.querySelectorAll("button")).find(
      (btn) => btn.textContent?.trim() === "Next",
    )!;
    act(() => {
      tourNextBtn.click();
    });
    expect(container.textContent).toContain("Tour · 02 / 05");
    expect(container.textContent).toContain("Pause Site or Turn Off");
    const pauseHighlighted = container.querySelector(
      '[data-tour="pause-controls"][data-tour-active="true"]',
    );
    expect(pauseHighlighted).not.toBeNull();

    // Persistence verified in localStorage fallback
    const savedRaw = localStorage.getItem("exchangeit:settings");
    expect(savedRaw).not.toBeNull();
    expect(JSON.parse(savedRaw!).onboardingCompleted).toBe(true);

    // Unmount and remount simulates re-opening the extension
    act(() => {
      root.unmount();
    });
    root = createRoot(container);
    act(() => {
      root.render(<App />);
    });
    await flushMicrotasks();

    expect(container.textContent).not.toContain("Setup · 01 / 03");
    expect(container.textContent).toContain("Quick Convert");
  });
});
