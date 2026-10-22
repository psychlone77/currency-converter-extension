interface SwissSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  signalOn?: boolean;
  disabled?: boolean;
}

export function SwissSwitch({
  checked,
  onChange,
  label,
  signalOn = false,
  disabled = false,
}: SwissSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-[2px] border transition-colors duration-120 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rule-strong)] ${
        disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"
      } ${
        checked
          ? signalOn
            ? "border-[var(--accent-signal)] bg-[var(--accent-signal)]"
            : "border-[var(--rule-strong)] bg-[var(--ink-primary)]"
          : "border-[var(--rule-hairline)] bg-[var(--surface-subtle)]"
      }`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 rounded-[1px] transition-transform duration-120 ${
          checked
            ? signalOn
              ? "translate-x-[17px] bg-[var(--accent-signal-ink)]"
              : "translate-x-[17px] bg-[var(--surface-canvas)]"
            : "translate-x-[2px] bg-[var(--ink-muted)]"
        }`}
      />
    </button>
  );
}
