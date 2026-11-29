import { useEffect } from "react";
import type { TourStep } from "./tourSteps";

interface GuidedTourProps {
  steps: TourStep[];
  stepIndex: number;
  onNext: () => void;
  onBack: () => void;
  onClose: () => void;
}

export function GuidedTour({
  steps,
  stepIndex,
  onNext,
  onBack,
  onClose,
}: GuidedTourProps) {
  const step = steps[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === steps.length - 1;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        onNext();
      } else if (e.key === "ArrowLeft" && !isFirst) {
        e.preventDefault();
        onBack();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isFirst, onBack, onClose, onNext]);

  if (!step) return null;

  const currentNum = String(stepIndex + 1).padStart(2, "0");
  const totalNum = String(steps.length).padStart(2, "0");

  return (
    <aside
      aria-label="Quick tour"
      className="sticky bottom-0 z-30 border-t-2 border-[var(--rule-strong)] bg-[var(--surface-canvas)] px-4 py-3"
    >
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="cap-trim text-[10px] font-bold uppercase leading-none tracking-[0.08em] text-[var(--accent-signal)] tabular-nums">
          Tour · {currentNum} / {totalNum}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="cap-trim text-[10px] font-semibold uppercase leading-none tracking-[0.06em] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
        >
          Skip
        </button>
      </div>

      <h3 className="text-xs font-semibold text-[var(--ink-primary)]">
        {step.title}
      </h3>
      <p className="mt-1 text-[11px] leading-snug text-[var(--ink-secondary)]">
        {step.description}
      </p>

      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1" aria-hidden="true">
          {steps.map((item, idx) => (
            <span
              key={item.id}
              className={`h-[3px] w-3 ${
                idx === stepIndex
                  ? "bg-[var(--accent-signal)]"
                  : idx < stepIndex
                    ? "bg-[var(--ink-primary)]"
                    : "bg-[var(--rule-hairline)]"
              }`}
            />
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {!isFirst && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex h-7 items-center justify-center rounded-[2px] border border-[var(--rule-hairline)] bg-[var(--surface-elevated)] px-2.5 text-[11px] font-medium text-[var(--ink-secondary)] transition-colors duration-120 hover:border-[var(--rule-strong)] hover:text-[var(--ink-primary)]"
            >
              Back
            </button>
          )}
          <button
            type="button"
            onClick={onNext}
            className="inline-flex h-7 items-center justify-center rounded-[2px] border border-[var(--rule-strong)] bg-[var(--ink-primary)] px-3 text-[11px] font-semibold text-[var(--surface-canvas)] transition-opacity duration-120 hover:opacity-90"
          >
            {isLast ? "Done" : "Next"}
          </button>
        </div>
      </div>
    </aside>
  );
}
