# ImpulseBlocker

This repository contains a cross-browser web extension prototype called **ImpulseBlocker**.
Its goal is to detect checkout/payment/cart pages and introduce a configurable cooling-off interstitial (default 24 hours) to reduce impulse purchases.

Contents
- `manifest.json` — Chrome / Edge (Manifest V3)
- `manifest.firefox.json` — Firefox-adapted manifest (MV2-like)
- `background.js` — service worker / background script handling detection
- `interstitial.html|css|js` — full-page blocking UI
- `popup.html|js` — browser action popup for quick actions
- `options.html|js` — settings and export/import
- `utils/` — small helper modules
- `_locales/en/messages.json` — i18n skeleton
- `icons/` — simple SVG icon placeholders

Getting started (development)

1. Load unpacked extension in Chrome/Edge:

	- Open `chrome://extensions/`
	- Enable Developer Mode
	- Load unpacked and select this repo's root directory

2. For Firefox (temporary load):

	- Open `about:debugging#/runtime/this-firefox`
	- Click "Load Temporary Add-on" and pick `manifest.firefox.json`

Notes on implementation

- Detection: background script uses `webNavigation.onCommitted` and heuristic regex + keyword patterns. Patterns are configurable in `options.html`.
- Blocking: when a checkout-like URL is detected, the extension sets a per-domain `firstAttemptTs` and redirects the tab to `interstitial.html`. The interstitial displays a countdown and unlock time.
- Storage: uses `chrome.storage.local` to store `settings`, `domains`, and `pendingInterstitial` (used to pass interstitial payload to the UI). No external network calls are made.
- Accessibility: interstitial is keyboard-accessible, respects `prefers-reduced-motion`, and uses ARIA dialog role.
- Privacy: no PII or external telemetry by default. The code keeps only domain-level timestamps and counters.

Limitations and future improvements

- eTLD+1 extraction uses a naive heuristic (last two labels). Use an official public suffix list for production.
- Icons are placeholder SVGs. Replace with proper artwork before publishing.
- The override flow is implemented client-side and logs override counts locally. In production, consider secure storage and further auditability.
