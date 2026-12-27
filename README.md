# ehinium Universal Converter

<p align="center">
  <img src="https://imgur.com/SF6JmXK.png" alt="Preview" width="60%">
</p>

<p align="center">
  <strong>Automatic currency and unit conversion, directly inside the web.</strong>
</p>

<p align="center">
  Convert prices and measurements as you browse, without copying values into a separate calculator.
</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/ehinium-universal-convert/feafalbcngocmfihiophdhjneclnjncd">View on Chrome Web Store</a>
</p>

<p align="center">
  <img alt="Manifest V3" src="https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?logo=googlechrome&logoColor=white">
  <img alt="React" src="https://img.shields.io/badge/React-19-20232A?logo=react&logoColor=61DAFB">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white">
  <img alt="License" src="https://img.shields.io/badge/License-Elastic%202.0-6B7280">
</p>

---

## Overview

ehinium Universal Converter is a browser extension that detects supported currencies and measurement units on websites and displays their converted values inline.

It is designed to stay lightweight, readable, and unobtrusive while supporting real-world pages with dynamic content, complex price layouts, and light or dark themes.

## Highlights

- **Automatic inline conversion** for supported fiat currencies
- **Measurement conversion** for common units
- **Manual converter** inside the extension popup
- **Choice of what to convert**: currencies, units, or both
- **Per-site controls** for enabling or disabling conversion, and for the currency a site's `$` or `kr` stands for
- **Favorite currencies** on top of every currency list
- **Exact, rounded, or short prices** on pages, with the exact price in the tooltip and in copied text
- **English and Persian interface**, following the browser language, with a right-to-left layout and the Vazirmatn font for Persian
- **Website whitelist and blacklist**
- **System, light, and dark themes**
- **Keyboard-accessible controls**
- **Cached exchange rates** with provider fallback
- **Iranian Toman (`IRT`) conversion** for automatic and manual workflows
- **Manifest V3 architecture**
- **No remote UI code or runtime CDN dependencies**

## Interface

The extension includes two dedicated surfaces:

### Popup

A compact browser popup for frequent actions:

- Switch the target currency: press the currency, or start typing a code or name
- Turn conversion on or off for the current website, and see why it is off
- Set which currency the prices of the current website are in, when it is not detected correctly
- Turn conversion off on all websites
- Convert a value manually and copy the result
- See the age of the exchange rates, and try again when they could not be loaded

### Settings

A new installation opens a short setup with US dollars and the metric system preselected.

A full settings page with sections for:

- General preferences, including what to convert
- Currency configuration, including favorites and the price format
- Unit configuration
- Website rules
- Appearance
- About and project information

## How it works

1. The content script scans visible page text for supported values.
2. Detected currencies and units are parsed and normalized.
3. Valid values are converted using cached exchange rates or local conversion rules.
4. Converted values are rendered inline without replacing the original content.
5. Dynamic page updates are observed and processed automatically.

The renderer includes safeguards for:

- dynamically loaded content
- repeated page rerenders
- dark and light page backgrounds
- overlays, dialogs, and fullscreen media
- translated pages
- grouped and nested price layouts
- duplicate conversion prevention

## Exchange-rate providers

Global currencies use this fallback strategy:

1. **Frankfurter API** as the primary provider
2. **Fawaz Ahmed Currency API** as the fallback provider

Iranian market conversions use the **ehinium rates API** as an independent
USD/IRT bridge. Global conversion remains available if the Iranian bridge is
unavailable, and a cached Iranian rate may remain temporarily usable when a
refresh fails. Direct IRT ↔ IRR conversion uses the fixed local relationship
and does not make a live provider request.

### Iranian currency behavior

- IRT (Iranian Toman) is the selectable Iranian output currency.
- IRR remains accepted as input, including Rial, Rials, ریال, and supported decorated forms.
- Toman inputs include IRT, TMN, Toman, تومان, and supported decorated forms.
- Iranian output uses grouped Latin digits with the code after the amount, for example `20,000,000 IRT`, or `20,000,000 تومان` in the Persian interface.

Supported flows include:

- `100 USD → IRT`
- `100 EUR → IRT`
- `1,000,000 IRR → IRT`
- `1,000,000 ریال → IRT`

## Privacy

The extension does not require an account and does not sell user data.

Settings are stored through Chrome extension storage. Exchange-rate requests are made only to the configured rate providers.

Read the full privacy policy:

[Privacy Policy](https://ehinium.github.io/ehinium-universal-converter/privacy.html)

## Installation

### Chrome Web Store

[View on Chrome Web Store](https://chromewebstore.google.com/detail/ehinium-universal-convert/feafalbcngocmfihiophdhjneclnjncd)

### Load unpacked

1. Clone the repository:

```bash
git clone https://github.com/ehinium/ehinium-universal-converter.git
cd ehinium-universal-converter
```

2. Install dependencies:

```bash
npm install
```

3. For a local production build with Iranian rate access, create `.env.local`:

```dotenv
EUC_IRANIAN_RATES_TOKEN=your_token
```

A token compiled into a browser extension is extractable and must not be
treated as a strong secret. Do not commit `.env.local` or place administrative
credentials in the extension build.

4. Build the extension:

```bash
npm run build
```

5. Open `chrome://extensions`.
6. Enable **Developer mode**.
7. Select **Load unpacked**.
8. Choose the generated `dist` directory.

## Development

### Requirements

- Node.js
- npm
- Chrome or another Chromium-based browser

### Commands

```bash
npm run dev
npm test
npm run build
npm run test:perf
npm run lint
npm run build:release
npm run validate:release
```

### Architecture

```text
src/
├── background/       # Service worker
├── components/       # Shared UI components
├── content/          # Detection, scanning, and inline rendering
├── options/          # Settings application
├── popup/            # Extension popup
├── services/         # Settings, rates, site controls, and persistence
├── settings/         # Shared settings behavior and product components
├── styles/           # Global theme and design tokens
├── types/            # Shared TypeScript types
└── utils/            # Parsing, normalization, and conversion utilities
```

## Tech stack

- React
- TypeScript
- Vite
- Tailwind CSS
- shadcn/ui-style source components
- Radix UI
- Lucide icons
- Chrome Extension APIs
- Manifest V3

## Testing

Tests are standalone TypeScript scripts executed with `tsx`; the project does
not use Vitest. The normal suite includes the Iranian provider, cache,
orchestration, messaging, conversion, formatting, and status integrations.

The project includes regression coverage for:

- currency parsing and conversion
- unit parsing and conversion
- rate-provider fallback
- settings persistence
- popup and settings behavior
- content scanning and mutation handling
- badge rendering and visibility
- dynamic page rerenders
- theme behavior
- keyboard interaction
- release packaging

Run the complete suite:

```bash
npm test
npm run build
npm run test:perf
```

## Roadmap

Potential future additions include:

- cryptocurrency conversion
- gold and precious-metal conversion
- custom exchange rates
- configurable fee percentages
- multiple conversion profiles
- cloud synchronization

Roadmap items are exploratory and are not guaranteed release commitments.

## Contributing

Issues and focused pull requests are welcome.

Before submitting a change:

```bash
npm test
npm run lint
npm run build
```

For bug reports, include:

- the affected website
- the original text or value
- expected conversion
- actual behavior
- browser version
- relevant diagnostics when available

## License

This project is licensed under the [Elastic License 2.0](LICENSE).

You may use, copy, modify, and redistribute the software under the license terms. You may not provide the software to third parties as a hosted or managed service, and you may not remove or bypass protected licensing functionality.

This project is **source-available**, not OSI-approved open-source software.

The bundled [Vazirmatn](https://github.com/rastikerdar/vazirmatn) font has its own license, the [SIL Open Font License 1.1](public/fonts/OFL.txt).

Development-only browser performance comparison and extension instrumentation are documented in [docs/performance-audit.md](docs/performance-audit.md).

## Creator

Designed and built by **Ehsan Rabipour**.

- [Email](mailto:hello@ehsanrp.com)
- [Telegram](https://t.me/ehinium)
- [X](https://x.com/ehinium)
- [Instagram](https://instagram.com/ehinium)
- [GitHub](https://github.com/ehinium)

---

<p align="center">
  <a href="https://github.com/ehinium/ehinium-universal-converter">Repository</a>
  ·
  <a href="https://ehinium.github.io/ehinium-universal-converter/privacy.html">Privacy Policy</a>
</p>
