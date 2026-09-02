import type { ThemePreference } from "../shared/types";

const TOOLTIP_HOST_ID = "exchangeit-tooltip-host";
const TARGET_SELECTOR = '[data-exchangeit="1"][data-exchangeit-tooltip-value]';

const SHADOW_CSS = `
:host {
  all: initial;
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 2147483647;
}

:host([data-theme="light"]) {
  --bg: #F7F7F5;
  --ink: #111111;
  --muted: #6D6D67;
  --rule: #DDDDD8;
  --border: #111111;
}

:host([data-theme="dark"]) {
  --bg: #0E0E0E;
  --ink: #F5F5F2;
  --muted: #8A8A83;
  --rule: #2A2A27;
  --border: #2A2A27;
}

.pill {
  position: fixed;
  top: 0;
  left: 0;
  display: inline-flex;
  align-items: center;
  padding: 7px 10px;
  border-radius: 2px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--ink);
  font-family: var(--tooltip-font, "Hanken Grotesk", -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  pointer-events: none;
  opacity: 0;
  visibility: hidden;
  transform: translateY(2px);
  transition: opacity 120ms ease-out, transform 120ms ease-out;
}

.pill[data-visible="1"] {
  opacity: 1;
  visibility: visible;
  transform: translateY(0);
}

.value {
  font-size: var(--tooltip-size, 15px);
  font-weight: 600;
  color: var(--ink);
  line-height: 1;
  text-box-trim: trim-both;
  text-box-edge: cap alphabetic;
}

@media (prefers-reduced-motion: reduce) {
  .pill {
    transition: none;
    transform: none;
  }
}
`.trim();

let mountedDoc: Document | null = null;
let hostEl: HTMLDivElement | null = null;
let pillEl: HTMLDivElement | null = null;
let valueEl: HTMLSpanElement | null = null;
let activeTarget: Element | null = null;
let activeSource: "pointer" | "focus" | null = null;
let rafId: number | null = null;
let mediaQuery: MediaQueryList | null = null;
let mediaListener: (() => void) | null = null;
let cleanupDocListeners: (() => void) | null = null;

function resolveTarget(rawTarget: EventTarget | null): Element | null {
  if (!rawTarget) return null;
  const el =
    rawTarget instanceof Element
      ? rawTarget
      : (rawTarget as Node).parentElement ?? null;
  return el?.closest(TARGET_SELECTOR) ?? null;
}

function extractPointerCoords(
  event: Event,
): { x: number; y: number } | null {
  const candidate = event as Partial<MouseEvent>;
  if (
    typeof candidate.clientX === "number" &&
    typeof candidate.clientY === "number" &&
    Number.isFinite(candidate.clientX) &&
    Number.isFinite(candidate.clientY)
  ) {
    return { x: candidate.clientX, y: candidate.clientY };
  }
  return null;
}

function isPointInsideElement(el: Element, x: number, y: number): boolean {
  const rect = el.getBoundingClientRect();
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    x >= rect.left &&
    x <= rect.right &&
    y >= rect.top &&
    y <= rect.bottom
  );
}

function findTargetByRect(
  container: Element | null,
  x: number,
  y: number,
  doc: Document,
): Element | null {
  if (!container || container === doc.body || container === doc.documentElement) {
    return null;
  }
  const candidates = container.querySelectorAll(TARGET_SELECTOR);
  if (candidates.length === 0 || candidates.length > 24) {
    return null;
  }
  for (const candidate of candidates) {
    if (isPointInsideElement(candidate, x, y)) {
      return candidate;
    }
  }
  return null;
}

function resolveTargetAtPoint(
  doc: Document,
  rawTarget: EventTarget | null,
  x: number,
  y: number,
): Element | null {
  const direct = resolveTarget(rawTarget);
  if (direct) return direct;

  if (typeof doc.elementsFromPoint === "function") {
    const stack = doc.elementsFromPoint(x, y);
    for (const el of stack) {
      if (el === hostEl || hostEl?.contains(el)) continue;
      const match = el.closest(TARGET_SELECTOR);
      if (match) return match;
    }
  }

  let curr: Element | null =
    rawTarget instanceof Element
      ? rawTarget
      : (rawTarget as Node | null)?.parentElement ?? null;
  for (let depth = 0; depth < 3 && curr; depth += 1) {
    const hit = findTargetByRect(curr, x, y, doc);
    if (hit) return hit;
    curr = curr.parentElement;
  }

  return null;
}

function hidePill(): void {
  activeTarget = null;
  activeSource = null;
  if (!pillEl) return;
  pillEl.setAttribute("data-visible", "0");
  pillEl.setAttribute("aria-hidden", "true");
}

const DEFAULT_TOOLTIP_FONT_SIZE_PX = 15;
const MIN_TOOLTIP_FONT_SIZE_PX = 14;
const MAX_TOOLTIP_FONT_SIZE_PX = 18;

/**
 * Inherits the host document's base font size when sensible, falling back to 15px
 * and clamping to [14px, 18px] so CSS resets (`10px`) or huge hero bases stay legible.
 */
export function resolveSiteFontSize(doc: Document = document): number {
  const refEl = doc.body ?? doc.documentElement;
  if (!refEl) return DEFAULT_TOOLTIP_FONT_SIZE_PX;
  const win = doc.defaultView ?? window;
  const raw = win.getComputedStyle(refEl)?.fontSize;
  const parsed = raw ? Number.parseFloat(raw) : Number.NaN;
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_TOOLTIP_FONT_SIZE_PX;
  }
  return Math.min(
    MAX_TOOLTIP_FONT_SIZE_PX,
    Math.max(MIN_TOOLTIP_FONT_SIZE_PX, Math.round(parsed)),
  );
}

function applyTooltipFontSize(doc: Document): void {
  if (!hostEl) return;
  const baseSize = resolveSiteFontSize(doc);
  hostEl.style.setProperty("--tooltip-size", `${baseSize}px`);
}

interface ParsedRgb {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface SiteTooltipStyle {
  fontFamily: string | null;
  bg: string | null;
  ink: string | null;
  border: string | null;
}

const LIGHT_FALLBACK_BG: ParsedRgb = { r: 247, g: 247, b: 245, a: 1 }; // #F7F7F5
const LIGHT_FALLBACK_INK: ParsedRgb = { r: 17, g: 17, b: 17, a: 1 }; // #111111
const DARK_FALLBACK_BG: ParsedRgb = { r: 14, g: 14, b: 14, a: 1 }; // #0E0E0E
const DARK_FALLBACK_INK: ParsedRgb = { r: 245, g: 245, b: 242, a: 1 }; // #F5F5F2

function parseAlpha(raw: string | undefined): number {
  if (!raw) return 1;
  const trimmed = raw.trim();
  if (trimmed.endsWith("%")) {
    const pct = Number.parseFloat(trimmed.slice(0, -1));
    return Number.isFinite(pct) ? Math.min(1, Math.max(0, pct / 100)) : 1;
  }
  const num = Number.parseFloat(trimmed);
  return Number.isFinite(num) ? Math.min(1, Math.max(0, num)) : 1;
}

function parseCssColor(raw: string | null | undefined): ParsedRgb | null {
  if (!raw) return null;
  const normalized = raw.trim().toLowerCase();
  if (!normalized || normalized === "transparent") {
    return { r: 0, g: 0, b: 0, a: 0 };
  }

  const hexMatch = normalized.match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/);
  if (hexMatch) {
    const hex = hexMatch[1];
    if (hex.length === 3) {
      return {
        r: Number.parseInt(hex[0] + hex[0], 16),
        g: Number.parseInt(hex[1] + hex[1], 16),
        b: Number.parseInt(hex[2] + hex[2], 16),
        a: 1,
      };
    }
    return {
      r: Number.parseInt(hex.slice(0, 2), 16),
      g: Number.parseInt(hex.slice(2, 4), 16),
      b: Number.parseInt(hex.slice(4, 6), 16),
      a: hex.length === 8 ? Number.parseInt(hex.slice(6, 8), 16) / 255 : 1,
    };
  }

  const commaMatch = normalized.match(
    /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.%]+))?\s*\)$/,
  );
  if (commaMatch) {
    return {
      r: Math.min(255, Math.max(0, Number.parseFloat(commaMatch[1]))),
      g: Math.min(255, Math.max(0, Number.parseFloat(commaMatch[2]))),
      b: Math.min(255, Math.max(0, Number.parseFloat(commaMatch[3]))),
      a: parseAlpha(commaMatch[4]),
    };
  }

  const spaceMatch = normalized.match(
    /^rgba?\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.%]+))?\s*\)$/,
  );
  if (spaceMatch) {
    return {
      r: Math.min(255, Math.max(0, Number.parseFloat(spaceMatch[1]))),
      g: Math.min(255, Math.max(0, Number.parseFloat(spaceMatch[2]))),
      b: Math.min(255, Math.max(0, Number.parseFloat(spaceMatch[3]))),
      a: parseAlpha(spaceMatch[4]),
    };
  }

  return null;
}

function relativeLuminance(c: ParsedRgb): number {
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
}

function contrastRatio(a: ParsedRgb, b: ParsedRgb): number {
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function toRgbString(c: ParsedRgb): string {
  return `rgb(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)})`;
}

function toBorderString(ink: ParsedRgb): string {
  return `rgba(${Math.round(ink.r)}, ${Math.round(ink.g)}, ${Math.round(ink.b)}, 0.35)`;
}

/**
 * Samples the hovered price's font family and closest opaque surface/ink colors,
 * falling back to Paper Light / Carbon Dark polarity whenever contrast is below 4.5:1.
 */
export function resolveSiteTooltipStyle(
  target: Element,
  doc: Document = document,
): SiteTooltipStyle {
  const win = doc.defaultView ?? window;
  const fallbackEl = doc.body ?? doc.documentElement;
  const targetStyle = win.getComputedStyle(target);
  const fallbackStyle = fallbackEl ? win.getComputedStyle(fallbackEl) : null;

  const fontFamily =
    targetStyle?.fontFamily?.trim() ||
    fallbackStyle?.fontFamily?.trim() ||
    null;

  let bg: ParsedRgb | null = null;
  let curr: Element | null = target;
  while (curr) {
    const candidate = parseCssColor(win.getComputedStyle(curr)?.backgroundColor);
    if (candidate && candidate.a >= 0.85) {
      bg = candidate;
      break;
    }
    curr = curr.parentElement;
  }

  const targetInk = parseCssColor(targetStyle?.color);
  const fallbackInk = parseCssColor(fallbackStyle?.color);
  const ink =
    targetInk && targetInk.a >= 0.6
      ? targetInk
      : fallbackInk && fallbackInk.a >= 0.6
        ? fallbackInk
        : null;

  if (bg) {
    if (ink && contrastRatio(bg, ink) >= 4.5) {
      return {
        fontFamily,
        bg: toRgbString(bg),
        ink: toRgbString(ink),
        border: toBorderString(ink),
      };
    }
    const safeInk =
      relativeLuminance(bg) > 0.4 ? LIGHT_FALLBACK_INK : DARK_FALLBACK_INK;
    return {
      fontFamily,
      bg: toRgbString(bg),
      ink: relativeLuminance(bg) > 0.4 ? "#111111" : "#F5F5F2",
      border: toBorderString(safeInk),
    };
  }

  if (ink) {
    if (relativeLuminance(ink) > 0.5) {
      const safeInk =
        contrastRatio(DARK_FALLBACK_BG, ink) >= 4.5 ? ink : DARK_FALLBACK_INK;
      return {
        fontFamily,
        bg: "#0E0E0E",
        ink:
          safeInk === DARK_FALLBACK_INK ? "#F5F5F2" : toRgbString(safeInk),
        border: toBorderString(safeInk),
      };
    }
    const safeInk =
      contrastRatio(LIGHT_FALLBACK_BG, ink) >= 4.5 ? ink : LIGHT_FALLBACK_INK;
    return {
      fontFamily,
      bg: "#F7F7F5",
      ink:
        safeInk === LIGHT_FALLBACK_INK ? "#111111" : toRgbString(safeInk),
      border: toBorderString(safeInk),
    };
  }

  return { fontFamily, bg: null, ink: null, border: null };
}

function setOrRemoveVar(
  el: HTMLElement,
  name: string,
  value: string | null,
): void {
  if (value) {
    el.style.setProperty(name, value);
  } else {
    el.style.removeProperty(name);
  }
}

function applySiteTooltipStyle(target: Element, doc: Document): void {
  if (!hostEl) return;
  const resolved = resolveSiteTooltipStyle(target, doc);
  setOrRemoveVar(hostEl, "--tooltip-font", resolved.fontFamily);
  setOrRemoveVar(hostEl, "--bg", resolved.bg);
  setOrRemoveVar(hostEl, "--ink", resolved.ink);
  setOrRemoveVar(hostEl, "--border", resolved.border);
}

function showPillFor(target: Element, source: "pointer" | "focus"): void {
  if (!pillEl || !valueEl) return;
  const value = target.getAttribute("data-exchangeit-tooltip-value") ?? "";
  if (!value) {
    hidePill();
    return;
  }

  activeTarget = target;
  activeSource = source;
  valueEl.textContent = value;
  if (mountedDoc) {
    applyTooltipFontSize(mountedDoc);
    applySiteTooltipStyle(target, mountedDoc);
  }

  const win = mountedDoc?.defaultView ?? window;
  const targetRect = target.getBoundingClientRect();
  const pillRect = pillEl.getBoundingClientRect();

  const margin = 8;
  const gap = 8;
  const pillWidth = pillRect.width || 120;
  const pillHeight = pillRect.height || 24;

  const fitsAbove = targetRect.top >= pillHeight + gap + margin;
  const top = fitsAbove
    ? targetRect.top - pillHeight - gap
    : Math.min(
        win.innerHeight - pillHeight - margin,
        targetRect.bottom + gap,
      );

  const idealLeft = targetRect.left + targetRect.width / 2 - pillWidth / 2;
  const maxLeft = Math.max(margin, win.innerWidth - pillWidth - margin);
  const left = Math.max(margin, Math.min(idealLeft, maxLeft));

  pillEl.style.top = `${Math.round(top)}px`;
  pillEl.style.left = `${Math.round(left)}px`;
  pillEl.setAttribute("data-visible", "1");
  pillEl.setAttribute("aria-hidden", "false");
}

function clearMediaListener(): void {
  if (mediaQuery && mediaListener) {
    mediaQuery.removeEventListener("change", mediaListener);
  }
  mediaQuery = null;
  mediaListener = null;
}

export function updateCustomTooltipTheme(theme: ThemePreference): void {
  clearMediaListener();
  if (!hostEl) return;

  if (theme === "light" || theme === "dark") {
    hostEl.setAttribute("data-theme", theme);
    return;
  }

  const win = mountedDoc?.defaultView ?? window;
  const mq = win.matchMedia?.("(prefers-color-scheme: dark)");
  if (!mq) {
    hostEl.setAttribute("data-theme", "light");
    return;
  }

  const sync = () => {
    hostEl?.setAttribute("data-theme", mq.matches ? "dark" : "light");
  };
  sync();
  mediaQuery = mq;
  mediaListener = sync;
  mq.addEventListener("change", sync);
}

export function mountCustomTooltip(
  theme: ThemePreference,
  doc: Document = document,
): void {
  if (mountedDoc === doc && hostEl?.isConnected) {
    applyTooltipFontSize(doc);
    updateCustomTooltipTheme(theme);
    return;
  }

  unmountCustomTooltip(doc);

  const existing = doc.getElementById(TOOLTIP_HOST_ID);
  existing?.remove();

  const host = doc.createElement("div");
  host.id = TOOLTIP_HOST_ID;
  host.setAttribute("data-exchangeit", "1");

  const shadow = host.attachShadow({ mode: "open" });
  const style = doc.createElement("style");
  style.textContent = SHADOW_CSS;

  const pill = doc.createElement("div");
  pill.className = "pill";
  pill.setAttribute("role", "tooltip");
  pill.setAttribute("aria-hidden", "true");
  pill.setAttribute("data-visible", "0");

  const value = doc.createElement("span");
  value.className = "value";

  pill.append(value);
  shadow.append(style, pill);

  (doc.documentElement || doc.body)?.appendChild(host);

  mountedDoc = doc;
  hostEl = host;
  pillEl = pill;
  valueEl = value;

  const win = doc.defaultView ?? window;
  let pendingMove: { x: number; y: number; target: EventTarget | null } | null =
    null;

  const onPointerOver = (event: Event) => {
    const direct = resolveTarget(event.target);
    const coords = extractPointerCoords(event);
    const target =
      direct ??
      (coords ? resolveTargetAtPoint(doc, event.target, coords.x, coords.y) : null);
    if (target && (target !== activeTarget || activeSource !== "pointer")) {
      showPillFor(target, "pointer");
    }
  };

  const onPointerMove = (event: Event) => {
    const coords = extractPointerCoords(event);
    if (!coords) return;
    pendingMove = { x: coords.x, y: coords.y, target: event.target };
    if (rafId !== null) return;

    rafId = win.requestAnimationFrame(() => {
      rafId = null;
      const move = pendingMove;
      if (!move) return;
      const next = resolveTargetAtPoint(doc, move.target, move.x, move.y);
      if (next === activeTarget) return;
      if (next) {
        showPillFor(next, "pointer");
      } else if (activeSource === "pointer") {
        hidePill();
      }
    });
  };

  const onPointerOut = (event: Event) => {
    if (!activeTarget || activeSource !== "pointer") return;
    const related = (event as PointerEvent).relatedTarget as Node | null;
    if (related && activeTarget.contains(related)) {
      return;
    }
    const coords = extractPointerCoords(event);
    if (coords && isPointInsideElement(activeTarget, coords.x, coords.y)) {
      return;
    }
    hidePill();
  };

  const onFocusIn = (event: Event) => {
    const target = resolveTarget(event.target);
    if (target) {
      showPillFor(target, "focus");
    }
  };

  const onFocusOut = (event: Event) => {
    if (!activeTarget || activeSource !== "focus") return;
    const related = (event as FocusEvent).relatedTarget as Node | null;
    if (related && activeTarget.contains(related)) {
      return;
    }
    hidePill();
  };

  const onDocLeave = () => {
    if (activeSource === "pointer") {
      hidePill();
    }
  };

  const onViewportChange = () => {
    if (activeTarget) {
      hidePill();
    }
  };

  doc.addEventListener("pointerover", onPointerOver, {
    capture: true,
    passive: true,
  });
  doc.addEventListener("pointermove", onPointerMove, {
    capture: true,
    passive: true,
  });
  doc.addEventListener("pointerout", onPointerOut, {
    capture: true,
    passive: true,
  });
  doc.addEventListener("focusin", onFocusIn, { capture: true });
  doc.addEventListener("focusout", onFocusOut, { capture: true });
  doc.addEventListener("scroll", onViewportChange, {
    capture: true,
    passive: true,
  });
  doc.documentElement?.addEventListener("pointerleave", onDocLeave, {
    passive: true,
  });
  win.addEventListener("resize", onViewportChange, { passive: true });
  win.addEventListener("blur", onViewportChange, { passive: true });

  cleanupDocListeners = () => {
    if (rafId !== null) {
      win.cancelAnimationFrame(rafId);
      rafId = null;
    }
    doc.removeEventListener("pointerover", onPointerOver, { capture: true });
    doc.removeEventListener("pointermove", onPointerMove, { capture: true });
    doc.removeEventListener("pointerout", onPointerOut, { capture: true });
    doc.removeEventListener("focusin", onFocusIn, { capture: true });
    doc.removeEventListener("focusout", onFocusOut, { capture: true });
    doc.removeEventListener("scroll", onViewportChange, { capture: true });
    doc.documentElement?.removeEventListener("pointerleave", onDocLeave);
    win.removeEventListener("resize", onViewportChange);
    win.removeEventListener("blur", onViewportChange);
  };

  applyTooltipFontSize(doc);
  updateCustomTooltipTheme(theme);
}

export function unmountCustomTooltip(doc: Document = document): void {
  clearMediaListener();
  cleanupDocListeners?.();
  cleanupDocListeners = null;
  if (rafId !== null) {
    (doc.defaultView ?? window).cancelAnimationFrame(rafId);
    rafId = null;
  }

  hostEl?.remove();
  doc.getElementById(TOOLTIP_HOST_ID)?.remove();

  mountedDoc = null;
  hostEl = null;
  pillEl = null;
  valueEl = null;
  activeTarget = null;
  activeSource = null;
}
