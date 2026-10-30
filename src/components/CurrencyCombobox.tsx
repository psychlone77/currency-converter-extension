import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { POPULAR_CURRENCIES } from "../shared/currencies";
import type { CurrencyInfo } from "../shared/types";

interface CurrencyComboboxProps {
  label: string;
  value: string;
  currencies: CurrencyInfo[];
  onChange: (code: string) => void;
}

export function CurrencyCombobox({
  label,
  value,
  currencies,
  onChange,
}: CurrencyComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();
  const labelId = useId();

  const selected = useMemo(
    () =>
      currencies.find((c) => c.code === value) ?? {
        code: value,
        name: value,
        symbol: value,
      },
    [currencies, value],
  );

  const orderedOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      const popularSet = new Set<string>(POPULAR_CURRENCIES);
      const popular = POPULAR_CURRENCIES.map((code) =>
        currencies.find((c) => c.code === code),
      ).filter((c): c is CurrencyInfo => Boolean(c));
      const rest = currencies.filter((c) => !popularSet.has(c.code));
      return [...popular, ...rest];
    }

    return currencies.filter(
      (c) =>
        c.code.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.symbol.toLowerCase().includes(q),
    );
  }, [currencies, query]);

  useEffect(() => {
    if (!open) return undefined;

    const handleOutsideClick = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
        setQuery("");
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [open]);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  }, [open]);

  const clampedHighlight = Math.min(
    highlightedIndex,
    Math.max(0, orderedOptions.length - 1),
  );

  const selectOption = (code: string) => {
    onChange(code);
    setOpen(false);
    setQuery("");
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (!open) {
      if (
        event.key === "ArrowDown" ||
        event.key === "Enter" ||
        event.key === " "
      ) {
        event.preventDefault();
        setHighlightedIndex(0);
        setOpen(true);
      }
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      setQuery("");
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlightedIndex((prev) =>
        orderedOptions.length === 0 ? 0 : (prev + 1) % orderedOptions.length,
      );
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlightedIndex((prev) =>
        orderedOptions.length === 0
          ? 0
          : (prev - 1 + orderedOptions.length) % orderedOptions.length,
      );
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      const target = orderedOptions[clampedHighlight];
      if (target) {
        selectOption(target.code);
      }
    }
  };

  return (
    <div ref={containerRef} className="relative" onKeyDown={handleKeyDown}>
      {label && (
        <span
          id={labelId}
          className="cap-trim mb-1.5 block text-[10px] font-semibold uppercase leading-none tracking-[0.08em] text-[var(--ink-secondary)]"
        >
          {label}
        </span>
      )}

      <button
        type="button"
        aria-labelledby={label ? labelId : undefined}
        aria-label={label ? undefined : "Select currency"}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={() => {
          setHighlightedIndex(0);
          setOpen((prev) => !prev);
        }}
        className={`flex h-10 w-full items-center justify-between gap-2 rounded-[2px] border bg-[var(--surface-elevated)] px-2.5 text-left transition-colors duration-120 focus-visible:outline-none ${
          open
            ? "border-[var(--rule-strong)]"
            : "border-[var(--rule-hairline)] hover:border-[var(--ink-muted)]"
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className="cap-trim text-sm font-semibold uppercase leading-none tracking-[0.04em] text-[var(--ink-primary)] tabular-nums">
            {selected.code}
          </span>
          <span className="cap-trim truncate py-[3px] text-xs leading-none text-[var(--ink-secondary)]">
            {selected.name}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="cap-trim text-xs leading-none text-[var(--ink-muted)]">
            {selected.symbol}
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)] transition-transform duration-120 ${
              open ? "rotate-180" : ""
            }`}
          />
        </div>
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-30 mt-1 rounded-[2px] border border-[var(--rule-strong)] bg-[var(--surface-elevated)]">
          <div className="flex items-center gap-2 border-b border-[var(--rule-hairline)] px-2.5 py-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setHighlightedIndex(0);
              }}
              placeholder="Search…"
              aria-label={`Search ${label}`}
              className="w-full bg-transparent text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
            />
          </div>

          <ul
            id={listboxId}
            role="listbox"
            aria-label={label}
            className="swiss-scroll max-h-48 overflow-y-auto py-1"
          >
            {orderedOptions.length === 0 ? (
              <li className="px-3 py-2.5 text-[11px] text-[var(--ink-muted)]">
                No matching currency
              </li>
            ) : (
              orderedOptions.map((item, idx) => {
                const isSelected = item.code === value;
                const isHighlighted = idx === clampedHighlight;
                const showPopularDivider =
                  !query.trim() && idx === POPULAR_CURRENCIES.length;

                return (
                  <li
                    key={item.code}
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => selectOption(item.code)}
                    className={`flex cursor-pointer items-center justify-between gap-2 px-2.5 py-1.5 text-xs transition-colors duration-100 ${
                      showPopularDivider
                        ? "border-t border-[var(--rule-hairline)]"
                        : ""
                    } ${
                      isHighlighted
                        ? "bg-[var(--surface-subtle)]"
                        : "bg-transparent"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="cap-trim w-9 shrink-0 text-xs font-semibold leading-none text-[var(--ink-primary)] tabular-nums">
                        {item.code}
                      </span>
                      <span className="cap-trim truncate py-[3px] leading-none text-[var(--ink-secondary)]">
                        {item.name}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="cap-trim text-[11px] leading-none text-[var(--ink-muted)]">
                        {item.symbol}
                      </span>
                      {isSelected && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent-signal)]" />
                      )}
                    </div>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
