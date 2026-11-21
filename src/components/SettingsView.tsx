import { useId } from "react";
import { ArrowLeft, Info } from "lucide-react";
import type {
  CurrencyInfo,
  DisplayMode,
  ExtensionSettings,
} from "../shared/types";
import { CurrencyCombobox } from "./CurrencyCombobox";
import { SwissSwitch } from "./SwissSwitch";
import { WebpagePreview } from "./WebpagePreview";

interface SettingToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  switchLabel: string;
  onChange: (next: boolean) => void;
}

function SettingToggleRow({
  label,
  description,
  checked,
  disabled,
  switchLabel,
  onChange,
}: SettingToggleRowProps) {
  const tipId = useId();

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="relative flex min-w-0 items-center gap-1.5">
        <span className="cap-trim text-xs font-medium leading-none text-[var(--ink-primary)]">
          {label}
        </span>
        <button
          type="button"
          aria-label={`About ${label}`}
          aria-describedby={tipId}
          className="peer inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors duration-120 hover:text-[var(--ink-primary)] focus-visible:text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--rule-strong)]"
        >
          <Info className="h-3.5 w-3.5 shrink-0" />
        </button>
        <span
          id={tipId}
          role="tooltip"
          className="pointer-events-none invisible absolute bottom-[calc(100%+6px)] left-0 z-20 w-60 rounded-[2px] border border-[var(--rule-strong)] bg-[var(--surface-canvas)] px-2.5 py-2 text-[11px] font-normal leading-snug text-[var(--ink-primary)] opacity-0 transition-opacity duration-120 peer-hover:visible peer-hover:opacity-100 peer-focus-visible:visible peer-focus-visible:opacity-100"
        >
          {description}
        </span>
      </div>

      <SwissSwitch
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        label={switchLabel}
      />
    </div>
  );
}

interface SettingsViewProps {
  settings: ExtensionSettings;
  currencies: CurrencyInfo[];
  rates: Record<string, number> | null;
  onUpdate: (patch: Partial<ExtensionSettings>) => void;
  onBack: () => void;
  onReplayOnboarding?: () => void;
  onReplayTour?: () => void;
}

export function SettingsView({
  settings,
  currencies,
  rates,
  onUpdate,
  onBack,
  onReplayOnboarding,
  onReplayTour,
}: SettingsViewProps) {
  const isTooltipMode = settings.displayMode === "tooltip";
  const tooltipVisible = isTooltipMode || settings.showHoverTooltip;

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
      detail: "Keep original price and convert in tooltip",
    },
  ];

  return (
    <div className="flex flex-1 flex-col">
      {/* Settings Header */}
      <div className="flex items-center gap-2.5 border-b border-[var(--rule-hairline)] px-4 py-2.5">
        <button
          type="button"
          onClick={onBack}
          title="Back"
          aria-label="Back to main view"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] border border-[var(--rule-hairline)] text-[var(--ink-secondary)] transition-colors duration-120 hover:border-[var(--rule-strong)] hover:text-[var(--ink-primary)]"
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
        </button>
        <span className="cap-trim text-xs font-bold uppercase leading-none tracking-[0.08em] text-[var(--ink-primary)]">
          Settings
        </span>
      </div>

      {/* Live Webpage Demo Preview */}
      <section className="border-b border-[var(--rule-hairline)] px-4 py-3.5">
        <WebpagePreview settings={settings} rates={rates} />
      </section>

      {/* Default Target Currency */}
      <section className="border-b border-[var(--rule-hairline)] px-4 py-3.5">
        <span className="cap-trim mb-1 block text-[10px] font-semibold uppercase leading-none tracking-[0.08em] text-[var(--ink-secondary)]">
          Default Currency
        </span>
        <p className="mb-2 text-[11px] text-[var(--ink-muted)]">
          What currency you want to see prices in
        </p>

        <CurrencyCombobox
          label=""
          value={settings.targetCurrency}
          currencies={currencies}
          onChange={(code) => onUpdate({ targetCurrency: code })}
        />
      </section>

      {/* Display Mode */}
      <section className="border-b border-[var(--rule-hairline)] px-4 py-3.5">
        <span className="cap-trim mb-2 block text-[10px] font-semibold uppercase leading-none tracking-[0.08em] text-[var(--ink-secondary)]">
          Price Display
        </span>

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
      </section>

      {/* Detection & Tooltip Options */}
      <section className="border-b border-[var(--rule-hairline)] px-4 py-3.5">
        <div className="space-y-2.5">
          <SettingToggleRow
            label="Split-element prices"
            description="Detects prices split across multiple HTML tags, such as superscript cents or separate symbol spans."
            checked={settings.splitElementPrices}
            onChange={(next) => onUpdate({ splitElementPrices: next })}
            switchLabel="Toggle split-element price detection"
          />

          <SettingToggleRow
            label="Original price tooltip"
            description="Shows the original webpage price when you hover over a converted amount. Always enabled in Underline & hover mode."
            checked={isTooltipMode ? true : settings.showHoverTooltip}
            disabled={isTooltipMode}
            onChange={(next) => onUpdate({ showHoverTooltip: next })}
            switchLabel="Toggle original price hover tooltip"
          />

          <SettingToggleRow
            label="Custom themed tooltip"
            description="Displays a tooltip matching the website's font and colors. Turn off to use your browser's default hover tooltip."
            checked={settings.customTooltip}
            disabled={!tooltipVisible}
            onChange={(next) => onUpdate({ customTooltip: next })}
            switchLabel="Toggle custom themed tooltip"
          />
        </div>
      </section>

      {/* Setup & Quick Tour */}
      {(onReplayOnboarding || onReplayTour) && (
        <section className="border-b border-[var(--rule-hairline)] px-4 py-3.5">
          <span className="cap-trim mb-2 block text-[10px] font-semibold uppercase leading-none tracking-[0.08em] text-[var(--ink-secondary)]">
            Guide
          </span>
          <div className="grid grid-cols-2 gap-2">
            {onReplayOnboarding && (
              <button
                type="button"
                onClick={onReplayOnboarding}
                className="flex h-8 items-center justify-center rounded-[2px] border border-[var(--rule-hairline)] bg-[var(--surface-elevated)] text-xs font-medium text-[var(--ink-primary)] transition-colors duration-120 hover:border-[var(--rule-strong)]"
              >
                Run setup
              </button>
            )}
            {onReplayTour && (
              <button
                type="button"
                onClick={onReplayTour}
                className="flex h-8 items-center justify-center rounded-[2px] border border-[var(--rule-hairline)] bg-[var(--surface-elevated)] text-xs font-medium text-[var(--ink-primary)] transition-colors duration-120 hover:border-[var(--rule-strong)]"
              >
                Quick tour
              </button>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
