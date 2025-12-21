/*
  background.js - Service worker / background script
  Core responsibilities:
  - detect checkout-like navigations
  - set per-domain firstAttempt timestamps
  - redirect blocked tabs to interstitial.html and pass state via storage

  Note: This is a pragmatic implementation that uses webNavigation.onCommitted.
*/

const DEFAULT_SETTINGS = {
  enabled: true,
  delayHours: 24,
  allowlist: [],
  blocklist: [],
  patterns: [
    "/checkout",
    "/payment",
    "/pay",
    "/billing",
    "/place-order",
    "/purchase",
    "/order/confirm",
    "?checkout=",
    "?step=payment",
    "?pay=1",
    "checkout.",
    "payments."
  ],
  override: { enabled: true, passphrase: "I will reconsider this purchase", waitMinutes: 2 },
  storageMode: "local",
  telemetry: { enabled: false }
};

const DEFAULT_REGEX = [
  /\/checkout(\/|$)/i,
  /\/payment(\/|$)/i,
  /\/billing(\/|$)/i,
  /\/place-?order(\/|$)/i,
  /\/order\/(confirm|summary|review)/i,
  /[?&](checkout|step=payment|pay=1)/i,
  /^(checkout|payments)\./i
];

const TARGET_HOST_PATTERNS = [/\.lazada\./i, /\.shopee\./i, /\.shoppee\./i];

// Helper: promisified storage get
function storageGet(keys) {
  return new Promise((resolve) => {
    chrome.storage.local.get(keys, (res) => resolve(res));
  });
}

function storageSet(obj) {
  return new Promise((resolve) => {
    chrome.storage.local.set(obj, () => resolve());
  });
}

function getSettingsFromStorage() {
  return storageGet(["settings"]).then((data) => {
    const s = data.settings || DEFAULT_SETTINGS;
    // merge missing fields
    return Object.assign({}, DEFAULT_SETTINGS, s);
  });
}

function isHostnameHinted(hostname) {
  if (!hostname) return false;
  return /(^|\.)?(checkout|payments)\./i.test(hostname);
}

function isTargetHost(hostname) {
  if (!hostname) return false;
  return TARGET_HOST_PATTERNS.some((rx) => rx.test(hostname));
}

function isUrlMatching(url, settings) {
  try {
    const u = new URL(url);
    const path = u.pathname + u.search;
    for (const r of DEFAULT_REGEX) if (r.test(path) || r.test(u.hostname)) return true;
    // also allow user-supplied keyword patterns (strings matched case-insensitive)
    if (settings && Array.isArray(settings.patterns)) {
      for (const p of settings.patterns) {
        try {
          if (!p) continue;
          if (/^\/.+\/[a-z]*$/i.test(p)) {
            // string looks like regex literal /.../i
            const last = p.lastIndexOf('/');
            const body = p.slice(1, last);
            const flags = p.slice(last + 1);
            const rx = new RegExp(body, flags);
            if (rx.test(path) || rx.test(u.hostname)) return true;
          } else {
            const needle = p.toLowerCase();
            if (path.toLowerCase().includes(needle) || u.hostname.toLowerCase().includes(needle)) return true;
          }
        } catch (e) {
          // ignore bad patterns
        }
      }
    }
    return false;
  } catch (e) {
    return false;
  }
}

function extractETLDPlusOne(hostname) {
  // Simple heuristic: if hostname has >2 parts, take last 2. Not perfect for co.uk etc.
  if (!hostname) return hostname;
  const parts = hostname.split('.');
  if (parts.length <= 2) return hostname;
  return parts.slice(-2).join('.');
}

async function handleNavigation(details) {
  if (details.frameId !== 0) return; // only top-level navigations
  const url = details.url;
  const settings = await getSettingsFromStorage();
  if (!settings.enabled) return;

  let hostname;
  try { hostname = new URL(url).hostname; } catch (e) { return; }
  if (!isTargetHost(hostname)) return;
  const domain = extractETLDPlusOne(hostname);

  // allowlist precedence
  if (settings.allowlist && settings.allowlist.includes(domain)) return;
  if (settings.blocklist && settings.blocklist.includes(domain)) {
    // always block if in blocklist
  }

  const matched = isUrlMatching(url, settings);
  if (!matched) return;

  // storage schema access
  const store = await storageGet(["domains"]);
  const domains = store.domains || {};
  const now = Date.now();
  const domainEntry = domains[domain] || {};

  // Respect snooze window if set
  if (domainEntry.snoozeUntilTs && domainEntry.snoozeUntilTs > now) {
    return;
  }

  const delayMs = (settings.delayHours || 24) * 3600 * 1000;

  if (!domainEntry.firstAttemptTs) {
    // first attempt — set timestamp and block
    domainEntry.firstAttemptTs = now;
    domainEntry.lastBlockedTs = now;
    domains[domain] = domainEntry;
    await storageSet({ domains });
  } else {
    // existing entry: check if still within window
    const allowedTime = domainEntry.firstAttemptTs + delayMs;
    if (now >= allowedTime && !(settings.blocklist || []).includes(domain)) {
      // allow navigation
      return;
    }
    domainEntry.lastBlockedTs = now;
    domains[domain] = domainEntry;
    await storageSet({ domains });
  }

  // Prepare interstitial payload in storage and redirect
  const pending = {
    domain,
    originalUrl: url,
    tabId: details.tabId,
    startedAt: now,
    allowedAt: (domainEntry.firstAttemptTs || now) + delayMs
  };

  await storageSet({ pendingInterstitial: pending });

  // Redirect the tab to the extension's interstitial page
  try {
    const interstitialUrl = chrome.runtime.getURL('interstitial.html');
    chrome.tabs.update(details.tabId, { url: interstitialUrl });
  } catch (e) {
    // ignore
  }
}

// Attach listener (webNavigation preferable in MV3 service worker)
if (chrome.webNavigation && chrome.webNavigation.onCommitted) {
  chrome.webNavigation.onCommitted.addListener(handleNavigation, { url: [{ schemes: ["http", "https"] }] });
} else if (chrome.tabs && chrome.tabs.onUpdated) {
  chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.status === 'loading' && tab && tab.url) {
      handleNavigation({ frameId: 0, tabId, url: tab.url });
    }
  });
}

// Expose a debugging command to clear pending state
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.command === 'clearPending') {
    storageSet({ pendingInterstitial: null }).then(() => sendResponse({ ok: true }));
    return true;
  }
});
