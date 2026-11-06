import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { QuickCalculator } from "../QuickCalculator";

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

function setInputValue(input: HTMLInputElement, nextValue: string): void {
  const descriptor = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  );
  descriptor?.set?.call(input, nextValue);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("QuickCalculator", () => {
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

  it("formats counterpart values live and formats the edited field after typing", () => {
    act(() => {
      root.render(<QuickCalculator fromCode="USD" toCode="LKR" rate={298.5} />);
    });

    const fromInput = container.querySelector<HTMLInputElement>(
      'input[aria-label="Amount in USD"]',
    )!;
    const toInput = container.querySelector<HTMLInputElement>(
      'input[aria-label="Amount in LKR"]',
    )!;

    expect(fromInput.value).toBe("100");
    expect(toInput.value).toBe("29,850");

    // Focus left input and type an ungrouped large number
    act(() => {
      fromInput.focus();
    });
    act(() => {
      setInputValue(fromInput, "12995");
    });

    expect(fromInput.value).toBe("12995");
    expect(toInput.value).toBe("3,879,007.50");

    // Blurring formats the typed field with locality grouping
    act(() => {
      fromInput.blur();
    });
    expect(fromInput.value).toBe("12,995");

    // Pressing Enter formats immediately via blur
    act(() => {
      fromInput.focus();
    });
    act(() => {
      setInputValue(fromInput, "25000");
    });
    expect(fromInput.value).toBe("25000");
    act(() => {
      fromInput.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
      fromInput.blur();
    });
    expect(fromInput.value).toBe("25,000");
  });

  it("supports reverse typing and formatted paste in the target field", () => {
    act(() => {
      root.render(<QuickCalculator fromCode="USD" toCode="LKR" rate={300} />);
    });

    const fromInput = container.querySelector<HTMLInputElement>(
      'input[aria-label="Amount in USD"]',
    )!;
    const toInput = container.querySelector<HTMLInputElement>(
      'input[aria-label="Amount in LKR"]',
    )!;

    // Focusing the right field switches to plain editable form
    act(() => {
      toInput.focus();
    });
    expect(toInput.value).toBe("30000");

    act(() => {
      setInputValue(toInput, "15000");
    });
    expect(toInput.value).toBe("15000");
    expect(fromInput.value).toBe("50");

    act(() => {
      toInput.blur();
    });
    expect(toInput.value).toBe("15,000");

    // Pasting a formatted number with grouping commas works cleanly
    act(() => {
      fromInput.focus();
    });
    act(() => {
      setInputValue(fromInput, "12,995.50");
    });
    expect(fromInput.value).toBe("12995.50");

    act(() => {
      fromInput.blur();
    });
    expect(fromInput.value).toBe("12,995.50");
    expect(toInput.value).toBe("3,898,650");
  });
});
