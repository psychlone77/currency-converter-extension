import { useState, type KeyboardEvent } from "react";
import { Check, Copy } from "lucide-react";
import { formatSignedLocaleNumber } from "../content/parser";

interface QuickCalculatorProps {
  fromCode: string;
  toCode: string;
  rate: number | null;
}

const DECIMAL_INPUT_PATTERN = /^-?\d*\.?\d*$/;

function sanitizeQuickInput(raw: string): string | null {
  const noSpaces = raw.replace(/[\s\u00A0\u2009\u202F]/g, "");
  let normalized = noSpaces;

  if (noSpaces.includes(",")) {
    if (
      !noSpaces.includes(".") &&
      /^-?\d*,\d{0,2}$/.test(noSpaces)
    ) {
      normalized = noSpaces.replace(",", ".");
    } else {
      normalized = noSpaces.replace(/,/g, "");
    }
  }

  return DECIMAL_INPUT_PATTERN.test(normalized) ? normalized : null;
}

function toPlainEditableNumber(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  const safe = Object.is(rounded, -0) ? 0 : rounded;
  return Number.isInteger(safe) ? String(safe) : safe.toFixed(2);
}

export function QuickCalculator({
  fromCode,
  toCode,
  rate,
}: QuickCalculatorProps) {
  const [activeSide, setActiveSide] = useState<"from" | "to">("from");
  const [focusedSide, setFocusedSide] = useState<"from" | "to" | null>(null);
  const [rawInput, setRawInput] = useState("100");
  const [copied, setCopied] = useState(false);

  const parsedInput = Number.parseFloat(rawInput);
  const hasValidNumber =
    rawInput.trim() !== "" &&
    rawInput !== "-" &&
    rawInput !== "." &&
    rawInput !== "-." &&
    Number.isFinite(parsedInput);

  const fromNumeric =
    activeSide === "from"
      ? hasValidNumber
        ? parsedInput
        : Number.NaN
      : hasValidNumber && rate !== null && rate > 0
        ? parsedInput / rate
        : Number.NaN;

  const toNumeric =
    activeSide === "to"
      ? hasValidNumber
        ? parsedInput
        : Number.NaN
      : hasValidNumber && rate !== null && rate > 0
        ? parsedInput * rate
        : Number.NaN;

  const fromValue =
    focusedSide === "from"
      ? rawInput
      : Number.isFinite(fromNumeric)
        ? formatSignedLocaleNumber(fromNumeric)
        : "";

  const toValue =
    focusedSide === "to"
      ? rawInput
      : Number.isFinite(toNumeric)
        ? formatSignedLocaleNumber(toNumeric)
        : "";

  const counterpartCode = activeSide === "from" ? toCode : fromCode;
  const counterpartNumeric = activeSide === "from" ? toNumeric : fromNumeric;
  const canCopy = Number.isFinite(counterpartNumeric);

  const handleFocus = (side: "from" | "to") => {
    setFocusedSide(side);
    if (side !== activeSide) {
      const sideNumeric = side === "from" ? fromNumeric : toNumeric;
      setActiveSide(side);
      setRawInput(
        Number.isFinite(sideNumeric) ? toPlainEditableNumber(sideNumeric) : "",
      );
    }
  };

  const handleBlur = () => {
    setFocusedSide(null);
    if (hasValidNumber) {
      setRawInput(toPlainEditableNumber(parsedInput));
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.currentTarget.blur();
    }
  };

  const handleInputChange = (side: "from" | "to", value: string) => {
    const sanitized = sanitizeQuickInput(value);
    if (sanitized === null) return;
    setActiveSide(side);
    setRawInput(sanitized);
  };

  const handleCopy = async () => {
    if (!canCopy) return;
    const formatted = formatSignedLocaleNumber(counterpartNumeric);
    try {
      await navigator.clipboard.writeText(`${counterpartCode} ${formatted}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  return (
    <div>
      <span className="cap-trim mb-1.5 block text-[10px] font-semibold uppercase leading-none tracking-[0.08em] text-[var(--ink-secondary)]">
        Quick Convert
      </span>

      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-2">
        <div className="flex h-9 items-center rounded-[2px] border border-[var(--rule-hairline)] bg-[var(--surface-elevated)] px-2 focus-within:border-[var(--rule-strong)]">
          <input
            type="text"
            inputMode="decimal"
            value={fromValue}
            onFocus={() => handleFocus("from")}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            onChange={(e) => handleInputChange("from", e.target.value)}
            placeholder="0.00"
            aria-label={`Amount in ${fromCode}`}
            className="w-full min-w-0 bg-transparent text-xs font-medium text-[var(--ink-primary)] tabular-nums placeholder:text-[var(--ink-muted)] focus:outline-none"
          />
          <span className="cap-trim ml-1.5 shrink-0 text-[10px] font-semibold uppercase leading-none text-[var(--ink-muted)]">
            {fromCode}
          </span>
        </div>

        <span className="cap-trim text-xs leading-none text-[var(--ink-muted)]">=</span>

        <div className="flex h-9 items-center rounded-[2px] border border-[var(--rule-hairline)] bg-[var(--surface-elevated)] px-2 focus-within:border-[var(--rule-strong)]">
          <input
            type="text"
            inputMode="decimal"
            value={toValue}
            onFocus={() => handleFocus("to")}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            onChange={(e) => handleInputChange("to", e.target.value)}
            placeholder="0.00"
            aria-label={`Amount in ${toCode}`}
            className="w-full min-w-0 bg-transparent text-xs font-semibold text-[var(--ink-primary)] tabular-nums placeholder:text-[var(--ink-muted)] focus:outline-none"
          />
          <span className="cap-trim ml-1.5 shrink-0 text-[10px] font-semibold uppercase leading-none text-[var(--ink-muted)]">
            {toCode}
          </span>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          disabled={!canCopy}
          title={`Copy ${counterpartCode} value`}
          aria-label={`Copy ${counterpartCode} value`}
          className="flex h-9 w-8 shrink-0 items-center justify-center rounded-[2px] border border-[var(--rule-hairline)] bg-[var(--surface-elevated)] text-[var(--ink-muted)] transition-colors duration-120 hover:border-[var(--rule-strong)] hover:text-[var(--ink-primary)] disabled:opacity-40"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-[var(--accent-signal)]" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
        </button>
      </div>
    </div>
  );
}
