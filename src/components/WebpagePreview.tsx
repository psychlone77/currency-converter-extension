import { useState } from "react";
import { Globe } from "lucide-react";
import { formatTooltipAmount } from "../content/parser";
import { computeRate } from "../shared/currencies";
import type { ExtensionSettings } from "../shared/types";

interface WebpagePreviewProps {
  settings: ExtensionSettings;
  rates: Record<string, number> | null;
}

const SAMPLE_AMOUNT = 49;

export function WebpagePreview({ settings, rates }: WebpagePreviewProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);

  const isUkTarget = settings.targetCurrency === "GBP";
  const mockUrl = isUkTarget ? "www.example.us" : "www.example.uk";
  const demoFromCode = isUkTarget ? "USD" : "GBP";
  const demoOriginal = isUkTarget
    ? `$${SAMPLE_AMOUNT.toFixed(2)}`
    : `£${SAMPLE_AMOUNT.toFixed(2)}`;

  const liveRate = rates
    ? computeRate(rates, demoFromCode, settings.targetCurrency)
    : null;
  const fallbackRate = isUkTarget
    ? 0.79
    : settings.targetCurrency === "LKR"
      ? 380
      : 1.27;
  const effectiveRate = liveRate ?? fallbackRate;

  const convertedFormatted = (SAMPLE_AMOUNT * effectiveRate).toLocaleString(
    "en-US",
    {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    },
  );
  const demoConverted = `${settings.targetCurrency} ${convertedFormatted}`;

  const isTooltipMode = settings.displayMode === "tooltip";
  const tooltipVisible = isTooltipMode || settings.showHoverTooltip;
  const visiblePriceText = isTooltipMode ? demoOriginal : demoConverted;
  const tooltipText = isTooltipMode
    ? formatTooltipAmount(SAMPLE_AMOUNT * effectiveRate, settings.targetCurrency)
    : formatTooltipAmount(SAMPLE_AMOUNT, demoFromCode);

  const showDemoAnim = !isHovered && !isFocused && tooltipVisible;

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="cap-trim text-[10px] font-semibold uppercase leading-none tracking-[0.08em] text-[var(--ink-secondary)]">
          Webpage Preview
        </span>
        {tooltipVisible && (
          <span className="cap-trim text-[10px] leading-none text-[var(--ink-muted)]">
            Hover price
          </span>
        )}
      </div>

      <div
        data-preview-frame="1"
        onPointerEnter={() => setIsHovered(true)}
        onPointerLeave={() => setIsHovered(false)}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className="rounded-[2px] border border-[var(--rule-hairline)] bg-[var(--surface-elevated)]"
      >
        {/* Mock Browser URL Bar */}
        <div className="flex items-center gap-1.5 border-b border-[var(--rule-hairline)] bg-[var(--surface-subtle)] px-2.5 py-1.5">
          <Globe className="h-3 w-3 shrink-0 text-[var(--ink-muted)]" />
          <span
            data-preview-url={mockUrl}
            className="cap-trim truncate text-[10px] font-medium leading-none text-[var(--ink-secondary)]"
          >
            {mockUrl}
          </span>
        </div>

        {/* Mock Product Price Row */}
        <div className="flex items-center justify-between gap-3 px-3.5 py-3.5">
          <span className="text-xs font-medium text-[var(--ink-secondary)]">
            Studio Desk Lamp
          </span>

          <span
            tabIndex={tooltipVisible ? 0 : undefined}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            className={`group relative inline-block border-b border-dotted border-current text-sm font-semibold text-[var(--ink-primary)] tabular-nums focus-visible:outline-none ${
              tooltipVisible ? "cursor-help" : ""
            }`}
            style={{ textUnderlineOffset: "2px" }}
          >
            {tooltipVisible &&
              (settings.customTooltip ? (
                <span
                  aria-hidden="true"
                  className={`pointer-events-none invisible absolute bottom-[calc(100%+8px)] right-0 z-10 inline-flex items-center whitespace-nowrap rounded-[2px] border border-[var(--rule-strong)] bg-[var(--surface-canvas)] px-2.5 py-[7px] text-[var(--ink-primary)] opacity-0 transition-opacity duration-120 group-hover:visible group-hover:opacity-100 group-focus-visible:visible group-focus-visible:opacity-100 ${
                    showDemoAnim ? "demo-tooltip-anim" : ""
                  }`}
                >
                  <span className="cap-trim text-[15px] font-semibold leading-none text-[var(--ink-primary)] tabular-nums">
                    {tooltipText}
                  </span>
                </span>
              ) : (
                <span
                  aria-hidden="true"
                  className={`pointer-events-none invisible absolute bottom-[calc(100%+6px)] right-0 z-10 whitespace-nowrap rounded-[2px] border border-[#2A2A27] bg-[#222220] px-1.5 py-[3px] text-[11px] font-normal leading-[1.3] text-[#F5F5F2] opacity-0 tabular-nums transition-opacity duration-120 group-hover:visible group-hover:opacity-100 group-focus-visible:visible group-focus-visible:opacity-100 ${
                    showDemoAnim ? "demo-tooltip-anim" : ""
                  }`}
                >
                  {tooltipText}
                </span>
              ))}

            {visiblePriceText}

            {showDemoAnim && (
              <svg
                aria-hidden="true"
                data-demo-cursor="1"
                viewBox="0 0 18 22"
                className="demo-cursor-anim pointer-events-none absolute right-2 top-1/2 z-20 h-4 w-3.5 drop-shadow-none"
              >
                <path
                  d="M2 2 L2 17 L6.2 13.3 L9.3 20 L11.7 18.9 L8.6 12.2 L14.5 12.2 Z"
                  fill="var(--ink-primary)"
                  stroke="var(--surface-canvas)"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </span>
        </div>
      </div>
    </div>
  );
}
