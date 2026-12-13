# ExChangeIt

**Real-time webpage currency converter for Chrome.**  
Detects each site's currency automatically, converts prices inline or on hover, and formats tooltips to match the website.

![ExChangeIt live currency conversion demo](docs/header-demo.gif)

---

## Overview

| Feature | How It Works |
| :--- | :--- |
| **Auto-Detection** | Identifies page currency from commerce metadata, domain ccTLD, locale, and visible price symbols. |
| **Display Modes** | Switch between **Replace price** (inline swap) or **Underline & hover** (keep original price, convert in tooltip). |
| **Site-Matched Tooltips** | Inherits the webpage's typography and surface contrast automatically, with an option to fall back to native browser tooltips. |
| **Per-Site Control** | Override the source currency for a single domain, configure custom prefixes, or pause conversion per website. |
| **Quick Convert** | Two-way popup calculator with locale number formatting and one-click clipboard copy. |

---

## Install

1. Install dependencies and build the extension:

```bash
npm install
npm run build
```

2. Open `chrome://extensions` in Chrome and enable **Developer mode**.
3. Click **Load unpacked** and select the generated `dist/` folder.

---

## Quick Guide

| Task | Action |
| :--- | :--- |
| **First-time setup** | Follow the 3-step setup on launch to pick your target currency, display mode, and theme, then take the interactive tour. |
| **Change target currency** | Select a currency in the **To** field, or set a default anytime in **Settings**. |
| **Fix a specific website** | Switch **Auto** to **Manual** in the top strip to override just the current website without affecting other tabs. |
| **Pause a site or turn off** | Click **Pause** in the website bar to exclude one domain, or flip the top-right switch to pause globally. |
| **Customize tooltips & replay** | Open **Settings** to toggle split-element parsing, tooltips, theme preview, or replay the setup and quick tour. |

---

## Development

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Start Vite + CRXJS dev build watching changes into `dist/` |
| `npm test` | Run unit and DOM tests (`Vitest`) |
| `npm run lint` | Run `ESLint` checks across the repository |
| `npm run build` | Type-check (`tsc -b`) and build the production bundle |

See [DESIGN.md](DESIGN.md) for the Swiss Editorial design system and [AGENTS.md](AGENTS.md) for architecture and engineering invariants.
