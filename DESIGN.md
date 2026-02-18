# ExChangeIt — Swiss Editorial Design System (`DESIGN.md`)

## 1. Design Philosophy

ExChangeIt follows **Swiss International Typographic Style**:

- **Grid & Structural Clarity**: Every section is separated by crisp `1px` hairline horizontal and vertical rules rather than drop shadows, gradients, or floating cards.
- **High-Contrast Restraint**: Neutral paper/carbon surfaces paired with stark ink typography and a single functional accent (**Swiss Signal Red**).
- **Precision Numerals**: All exchange rates, ISO codes, calculator inputs/outputs, and timestamps use `tabular-nums` alignment so digits never jitter during live updates.
- **Zero Chrome Noise**: No decorative badges, no modal `alert()` dialogs, and no redundant Save buttons—every preference change takes effect immediately.

---

## 2. Color Palette & Semantic Tokens

### Paper Light (`:root` default)

| Token | Hex | Role |
| :--- | :--- | :--- |
| `--surface-canvas` | `#F7F7F5` | Warm Swiss paper background |
| `--surface-elevated` | `#FFFFFF` | Inputs, dropdown listboxes, calculator readout |
| `--surface-subtle` | `#EFEFEB` | Hover rows, inactive switch tracks, subtle highlights |
| `--ink-primary` | `#111111` | Headlines, currency codes, converted figures |
| `--ink-secondary` | `#52524E` | Currency names, field labels |
| `--ink-muted` | `#6D6D67` | Metadata, relative timestamps, footer attribution |
| `--rule-hairline` | `#DDDDD8` | `1px` structural section & grid dividers |
| `--rule-strong` | `#111111` | Active input focus frames, strong borders |
| `--accent-signal` | `#D92D20` | Active conversion dot, primary toggle ON, errors |
| `--accent-signal-ink` | `#FFFFFF` | Text/icons placed on Signal Red |

### Carbon Dark (`.dark` / `prefers-color-scheme: dark`)

| Token | Hex | Role |
| :--- | :--- | :--- |
| `--surface-canvas` | `#0E0E0E` | Deep carbon editorial background |
| `--surface-elevated` | `#171717` | Inputs, dropdown listboxes, calculator readout |
| `--surface-subtle` | `#222220` | Hover rows, inactive switch tracks, subtle highlights |
| `--ink-primary` | `#F5F5F2` | Headlines, currency codes, converted figures |
| `--ink-secondary` | `#A8A8A2` | Currency names, field labels |
| `--ink-muted` | `#8A8A83` | Metadata, relative timestamps, footer attribution |
| `--rule-hairline` | `#2A2A27` | `1px` structural section & grid dividers |
| `--rule-strong` | `#F5F5F2` | Active input focus frames, strong borders |
| `--accent-signal` | `#F04438` | Active conversion dot, primary toggle ON, errors |
| `--accent-signal-ink` | `#FFFFFF` | Text/icons placed on Signal Red |

> **Accent Restraint**: Signal Red is reserved exclusively for active extension status, the main On/Off toggle state, and actionable error alerts.

---

## 3. Typography

- **UI & Data Grotesk (`--font-sans`)**: `"Hanken Grotesk Variable", -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif` (locally bundled via `@fontsource-variable/hanken-grotesk`) with `font-variant-numeric: tabular-nums` enforced on all rates, codes, calculator inputs/outputs, and timestamps.

### Type Scale & Rules

| Role | Font | Size / Weight | Tracking / Features |
| :--- | :--- | :--- | :--- |
| Masthead Wordmark | `--font-sans` | `14px` / `700` | `0.12em` uppercase |
| Hero Exchange Rate | `--font-sans` | `20px` / `600` | `-0.02em`, `tabular-nums` |
| ISO Currency Code | `--font-sans` | `14px` / `600` | `0.04em` uppercase, `tabular-nums` |
| Section Micro-Label | `--font-sans` | `10px` / `600` | `0.08em` uppercase |
| Body & Dropdown Item | `--font-sans` | `13px` / `400–500` | normal |
| Metadata & Footer | `--font-sans` | `10px` / `400–500` | `0.04em`, `tabular-nums` |

---

## 4. Layout Grid, Spacing & Geometry

- **Base Grid Unit**: `4px` (`8px` / `12px` / `16px` / `20px` vertical rhythm).
- **Corner Radius**: Sharp `2px` maximum (`rounded-[2px]`) on inputs, buttons, and dropdowns; `0px` on full-bleed structural section rules; `9999px` only on the tiny status indicator dot (`6px`) and logo mark inner dot.
- **Elevation**: `0px` box-shadow across the UI. Popovers use `1px solid var(--rule-strong)` instead of blurred shadows.
- **Responsive Shell**:
  - **Extension Popup**: `min-w-[360px]` fixed compact viewport with zero horizontal overflow.
  - **Chrome Side Panel**: Fluid `w-full min-h-screen`, gracefully expanding horizontally up to `max-w-[560px]` centered or full-bleed with generous vertical breathing room.
  - **Active Site Strip**: Compact `--surface-subtle` hairline bar below the masthead displaying the active hostname, detected/overridden currency pill (with detection source on hover), inline override reset, and one-click per-site pause toggle.

---

## 5. Brand Mark (Option A — Universal Currency Glyph + Swiss Clock Dot)

- **Master Asset**: `public/images/logo.svg` (`128×128` grid-aligned SVG).
- **Construction**:
  - `#111111` ink square tile (`rx="16"` at 128px master scale for crisp toolbar framing on both light and dark Chrome toolbars).
  - `#F7F7F5` paper geometric ISO universal currency mark (`¤`): centered circle (`r="28"`, `stroke-width="11"`) with four 45° corner ticks.
  - `#D92D20` Swiss Signal Red centered dot (`r="10.5"`) echoing the Swiss railway clock and active status dot in the masthead.
- **Exports**: `icon-16.png`, `icon-32.png`, `icon-48.png`, `icon-128.png` under `public/images/`.

---

## 6. In-Page Conversion & Tooltip Spec

- Converted prices injected onto host webpages must inherit the surrounding page's `font-family`, `font-size`, `font-weight`, and `color` so page typography stays unbroken.
- Each converted price is wrapped in `<span data-exchangeit="1">` with:
  - `font-variant-numeric: tabular-nums`
  - Subtle `1px dotted currentColor` underline (`text-underline-offset: 2px`)
  - **Custom Swiss Tooltip** (default ON): Mounted inside an isolated Shadow DOM host (`#exchangeit-tooltip-host`) so host `overflow: hidden` never clips it and viewport edges flip/clamp automatically. Renders a compact single-row Swiss pill following the active **Paper Light** or **Carbon Dark** theme: Signal Red `5px` dot + uppercase micro-label (`ORIGINAL` or `CONVERTED`) + `1px` hairline vertical divider + bold `tabular-nums` amount. When disabled in Settings, falls back cleanly to the native HTML `title` attribute.

---

## 7. Accessibility & Motion

- **Contrast**: ≥ `4.5:1` for all body/metadata text and ≥ `3:1` for borders and interactive controls in both Paper Light and Carbon Dark.
- **Keyboard Support**: Full `ArrowUp` / `ArrowDown` / `Enter` / `Escape` navigation in currency comboboxes; visible `2px` `var(--rule-strong)` focus rings (`focus-visible`).
- **Motion**: Crisp `120ms ease-out` transitions for hover/toggle states only; respects `@media (prefers-reduced-motion: reduce)`.
