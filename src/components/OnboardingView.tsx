import { useState } from "react";
import { ArrowLeft, Monitor, Moon, Sun } from "lucide-react";
import type {
  CurrencyInfo,
  DisplayMode,
  ExtensionSettings,
  ThemePreference,
} from "../shared/types";
import { CurrencyCombobox } from "./CurrencyCombobox";
import { WebpagePreview } from "./WebpagePreview";

interface OnboardingViewProps {
  settings: ExtensionSettings;
  currencies: CurrencyInfo[];
  rates: Record<string, number> | null;
  onUpdate: (patch: Partial<ExtensionSettings>) => void;
  onComplete: (startTour: boolean) => void;
}

const POPULAR_CURRENCIES = ["USD", "EUR", "GBP", "AUD", "CAD", "INR", "LKR", "JPY"];

export function OnboardingView({
  settings,
  currencies,
  rates,
  onUpdate,
  onComplete,
}: OnboardingViewProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const isTooltipMode = settings.displayMode === "tooltip";

  const displayModes: Array<{
    value: DisplayMode;
    title: string;
    detail: string;
  }> = [
    {
      value: "replace",
      title: "Replace price",
      detail: "Swap webpage prices to converted currency",
    },
    {
      value: "tooltip",
      title: "Underline & hover",
      detail: "Keep original price, show converted on hover",
    },
  ];

  const themeOptions: Array<{
    value: ThemePreference;
    label: string;
    icon: typeof Monitor;
  }> = [
    { value: "system", label: "System", icon: Monitor },
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
  ];

  const displayLabel = isTooltipMode ? "Underline & hover" : "Replace price";
  const themeLabel =
    settings.theme === "dark"
      ? "Dark"
      : settings.theme === "light"
        ? "Light"
        : "System";

  return (
    <div className="flex flex-1 flex-col">
      {/* Top Progress Bar */}
      <div className="border-b border-[var(--rule-hairline)] px-4 py-3">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <span className="cap-trim text-[10px] font-bold uppercase leading-none tracking-[0.08em] text-[var(--ink-secondary)] tabular-nums">
            Setup · 0{step} / 03
          </span>
          <button
            type="button"
            onClick={() => onComplete(false)}
            className="cap-trim text-[10px] font-semibold uppercase leading-none tracking-[0.06em] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
          >
            Skip
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
          {[1, 2, 3].map((segment) => (
            <div
              key={segment}
              className={`h-[2px] ${
                segment <= step
                  ? "bg-[var(--ink-primary)]"
                  : "bg-[var(--rule-hairline)]"
              }`}
            />
          ))}
        </div>
      </div>

      {/* Step Content */}
      <div className="flex-1 px-4 py-4">
        {step === 1 && (
          <div>
            <h2 className="text-base font-semibold tracking-[-0.01em] text-[var(--ink-primary)]">
              Your currency
            </h2>
            <p className="mt-1 mb-3 text-xs text-[var(--ink-muted)]">
              Choose the currency you want webpage prices converted into.
            </p>

            <CurrencyCombobox
              label=""
              value={settings.targetCurrency}
              currencies={currencies}
              onChange={(code) => onUpdate({ targetCurrency: code })}
            />

            <span className="cap-trim mt-3.5 mb-2 block text-[10px] font-semibold uppercase leading-none tracking-[0.08em] text-[var(--ink-secondary)]">
              Popular
            </span>
            <div className="grid grid-cols-4 gap-1.5">
              {POPULAR_CURRENCIES.map((code) => {
                const selected = settings.targetCurrency === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => onUpdate({ targetCurrency: code })}
                    aria-pressed={selected}
                    className={`flex h-8 items-center justify-center rounded-[2px] border text-xs font-semibold uppercase tracking-[0.04em] tabular-nums transition-colors duration-120 ${
                      selected
                        ? "border-[var(--rule-strong)] bg-[var(--ink-primary)] text-[var(--surface-canvas)]"
                        : "border-[var(--rule-hairline)] bg-[var(--surface-elevated)] text-[var(--ink-primary)] hover:border-[var(--rule-strong)]"
                    }`}
                  >
                    <span className="cap-trim -mr-[0.04em]">{code}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {step === 2 && (
          <div>
            <h2 className="text-base font-semibold tracking-[-0.01em] text-[var(--ink-primary)]">
              How prices appear
            </h2>
            <p className="mt-1 mb-3 text-xs text-[var(--ink-muted)]">
              Pick how converted prices blend into pages you visit.
            </p>

            <div
              role="radiogroup"
              aria-label="Price display mode"
              className="grid grid-cols-2 gap-2"
            >
              {displayModes.map((mode) => {
                const active = settings.displayMode === mode.value;
                return (
                  <button
                    key={mode.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onUpdate({ displayMode: mode.value })}
                    className={`flex flex-col items-start rounded-[2px] border p-2.5 text-left transition-colors duration-120 ${
                      active
                        ? "border-[var(--rule-strong)] bg-[var(--surface-elevated)]"
                        : "border-[var(--rule-hairline)] bg-transparent hover:border-[var(--ink-muted)]"
                    }`}
                  >
                    <div className="mb-1 flex w-full items-center justify-between gap-1.5">
                      <span className="cap-trim text-xs font-semibold leading-none text-[var(--ink-primary)]">
                        {mode.title}
                      </span>
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          active
                            ? "bg-[var(--accent-signal)]"
                            : "border border-[var(--ink-muted)] bg-transparent"
                        }`}
                      />
                    </div>
                    <span className="text-[11px] leading-snug text-[var(--ink-muted)]">
                      {mode.detail}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-3.5">
              <WebpagePreview settings={settings} rates={rates} />
            </div>
          </div>
        )}

        {step === 3 && (
          <div>
            <h2 className="text-base font-semibold tracking-[-0.01em] text-[var(--ink-primary)]">
              Appearance
            </h2>
            <p className="mt-1 mb-3 text-xs text-[var(--ink-muted)]">
              Choose Paper Light, Carbon Dark, or match your system.
            </p>

            <div
              role="radiogroup"
              aria-label="Theme preference"
              className="grid grid-cols-3 gap-2"
            >
              {themeOptions.map((opt) => {
                const Icon = opt.icon;
                const active = settings.theme === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onUpdate({ theme: opt.value })}
                    className={`flex flex-col items-center justify-center gap-1.5 rounded-[2px] border py-3 text-center transition-colors duration-120 ${
                      active
                        ? "border-[var(--rule-strong)] bg-[var(--ink-primary)] text-[var(--surface-canvas)]"
                        : "border-[var(--rule-hairline)] bg-[var(--surface-elevated)] text-[var(--ink-primary)] hover:border-[var(--rule-strong)]"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="cap-trim text-[11px] font-semibold uppercase leading-none tracking-[0.04em]">
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 rounded-[2px] border border-[var(--rule-hairline)] bg-[var(--surface-elevated)]">
              <div className="grid grid-cols-3 divide-x divide-[var(--rule-hairline)]">
                <div className="px-2.5 py-2.5">
                  <span className="cap-trim block text-[9px] font-semibold uppercase leading-none tracking-[0.08em] text-[var(--ink-muted)]">
                    Currency
                  </span>
                  <span className="mt-1.5 block text-xs font-semibold text-[var(--ink-primary)] tabular-nums">
                    {settings.targetCurrency}
                  </span>
                </div>
                <div className="px-2.5 py-2.5">
                  <span className="cap-trim block text-[9px] font-semibold uppercase leading-none tracking-[0.08em] text-[var(--ink-muted)]">
                    Display
                  </span>
                  <span className="mt-1.5 block truncate text-xs font-semibold text-[var(--ink-primary)]">
                    {displayLabel}
                  </span>
                </div>
                <div className="px-2.5 py-2.5">
                  <span className="cap-trim block text-[9px] font-semibold uppercase leading-none tracking-[0.08em] text-[var(--ink-muted)]">
                    Theme
                  </span>
                  <span className="mt-1.5 block text-xs font-semibold text-[var(--ink-primary)]">
                    {themeLabel}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Action Bar */}
      <div className="mt-auto flex items-center justify-between gap-2 border-t border-[var(--rule-hairline)] px-4 py-3">
        {step > 1 ? (
          <button
            type="button"
            onClick={() => setStep((prev) => (prev === 3 ? 2 : 1))}
            className="inline-flex h-8 items-center gap-1 rounded-[2px] border border-[var(--rule-hairline)] bg-[var(--surface-elevated)] px-2.5 text-xs font-medium text-[var(--ink-secondary)] transition-colors duration-120 hover:border-[var(--rule-strong)] hover:text-[var(--ink-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back</span>
          </button>
        ) : (
          <div />
        )}

        {step < 3 ? (
          <button
            type="button"
            onClick={() => setStep((prev) => (prev === 1 ? 2 : 3))}
            className="inline-flex h-8 items-center justify-center rounded-[2px] border border-[var(--rule-strong)] bg-[var(--ink-primary)] px-4 text-xs font-semibold text-[var(--surface-canvas)] transition-opacity duration-120 hover:opacity-90"
          >
            Continue
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onComplete(false)}
              className="inline-flex h-8 items-center justify-center rounded-[2px] border border-[var(--rule-hairline)] bg-[var(--surface-elevated)] px-3 text-xs font-medium text-[var(--ink-secondary)] transition-colors duration-120 hover:border-[var(--rule-strong)] hover:text-[var(--ink-primary)]"
            >
              Skip tour
            </button>
            <button
              type="button"
              onClick={() => onComplete(true)}
              className="inline-flex h-8 items-center justify-center rounded-[2px] border border-[var(--rule-strong)] bg-[var(--ink-primary)] px-3.5 text-xs font-semibold text-[var(--surface-canvas)] transition-opacity duration-120 hover:opacity-90"
            >
              Start quick tour
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
