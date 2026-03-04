# AGENTS.md — ExChangeIt Extension Guide

This file provides repository context, architectural invariants, and verification rules for coding agents working on **ExChangeIt**.

---

## 1. Project Overview

**ExChangeIt** is a Chrome Manifest V3 extension that converts currency amounts on webpages in real time using React 19, TypeScript, Vite 7, Tailwind CSS v4 (`@tailwindcss/vite`), and `@crxjs/vite-plugin`.

### Directory Map

- `manifest.json` — MV3 manifest (`storage`, `sidePanel`, `activeTab`, host permissions for rate APIs, popup & side panel both served from `index.html`).
- `DESIGN.md` — Source of truth for the Swiss Editorial design system (colors, typography, spacing, logo, and in-page tooltip specs).
- `src/shared/`
  - `types.ts` — Shared `ExtensionSettings`, `RatesCache`, `CurrencyInfo`, `PageStatusResponse`, and runtime message unions.
  - `storage.ts` — Typed wrappers for `chrome.storage.sync` (settings, per-site overrides, excluded sites) and `chrome.storage.local` (rate cache), plus legacy migration.
  - `currencies.ts` — Native `Intl.DisplayNames` / `Intl.NumberFormat` currency metadata and null-safe `computeRate()`.
  - `currencySymbols.ts` — Currency symbol aliases, English stop-word ISO guards, ccTLD/region maps, and hostname normalizer.
- `src/background.ts` — MV3 service worker handling install/update migration, exchange rate fetching (`open.er-api.com` primary, `@fawazahmed0/currency-api` jsDelivr CDN fallback), 6-hour caching, and runtime messages.
- `src/content/` & `src/content.ts`
  - `siteDetector.ts` — 4-tier weighted webpage currency detector (structured commerce metadata, URL/ccTLD/locale, visible symbols/ISO text, fallback).
  - `parser.ts` — Multi-token regex builder, price range support, exact symbol/prefix stripping, US/EU numeric parsing, and output formatting.
  - `styles.ts` — Idempotent `<style id="exchangeit-styles">` injection for inline dotted marks and Swiss hover tooltips.
  - `dom.ts` — Text-node & split-element DOM conversion engine with lossless `revertAllConversions()`.
  - `content.ts` — Lifecycle controller reacting to `chrome.storage.onChanged`, `GET_PAGE_STATUS`, and debounced `MutationObserver`.
- `src/components/` & `src/hooks/` & `src/App.tsx` — Swiss editorial popup / side-panel React UI.

---

## 2. Critical Engineering Invariants

1. **Follow `DESIGN.md` strictly**:
   - Preserve Paper Light (`#F7F7F5`) and Carbon Dark (`#0E0E0E`) tokens, `1px` hairline grid rules, zero drop shadows, `tabular-nums`, and Swiss Signal Red restraint.
   - Bundle fonts locally (`@fontsource-variable/hanken-grotesk`) — never add external CDN `<link>` fonts to `index.html`.
2. **Chrome Storage Separation**:
   - Store lightweight user settings in `chrome.storage.sync`.
   - Store exchange rate caches **only** in `chrome.storage.local` (never `sync`, which has an 8 KB per-item limit).
   - `onInstalled` must migrate or fill missing defaults without overwriting existing user preferences on extension updates.
3. **Never Fabricate Exchange Rates**:
   - Never fall back to `1` (`rates[code] || 1`) when a currency code is missing or an API fetch fails. Return `null` / `{ ok: false, error }` so pages aren't silently misconverted at `1:1`.
4. **Instant Cross-Tab Sync**:
   - Settings changes persist immediately (`updateSettings()`) with zero `alert()` dialogs or manual Save buttons.
   - `src/content.ts` reacts directly to `chrome.storage.onChanged` (`sync`) so every open tab re-converts or reverts automatically.
5. **DOM Engine & Observer Safety**:
   - `MutationObserver` must observe `{ subtree: true, childList: true, characterData: true }` — **never** `attributes: true`.
   - Skip `[data-exchangeit="1"]`, `#exchangeit-styles`, `contenteditable` ancestors, inputs, textareas, selects, code/pre, scripts, styles, and SVGs.
   - Every DOM mutation (single-node or split-element) must be 100% lossless when `revertAllConversions()` runs.
6. **TypeScript Strictness**:
   - `tsconfig.app.json` has `strict`, `noUnusedLocals`, `noUnusedParameters`, and `verbatimModuleSyntax` enabled. Keep `tsc -b` error-free at all times.

---

## 3. Commands & Verification

```bash
npm run dev      # Start Vite + CRXJS HMR dev server (writes unpacked extension to dist/)
npm test         # Run Vitest unit & happy-dom DOM tests
npm run lint     # Run ESLint across the repository
npm run build    # Type-check (tsc -b) + production bundle (vite build)
```

Before concluding any task, ensure `npm test`, `npm run lint`, and `npm run build` all pass with exit code `0`.
To test manually in Chrome: open `chrome://extensions` → enable **Developer mode** → **Load unpacked** → select `dist/`.

---

## 4. Git & Commit Conventions

- Follow the `action: message` format for all commit messages, using a lowercase imperative verb followed by a concise description:
  - `feat:` new feature or user-facing capability
  - `fix:` bug fix or edge-case correction
  - `refactor:` internal restructuring without behavior change
  - `style:` CSS tokens, layout, or visual styling updates
  - `docs:` documentation (`README.md`, `DESIGN.md`, `AGENTS.md`, demo assets)
  - `test:` unit or DOM tests
  - `chore:` build configuration, dependencies, or repository housekeeping
- Keep each commit focused on a single cohesive change.
