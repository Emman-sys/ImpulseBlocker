async function getCurrentTab() {
  return new Promise((resolve) => chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => resolve(tabs[0])));
}

async function init() {
  const tab = await getCurrentTab();
  const info = document.getElementById('domainInfo');
  const status = document.getElementById('status');
  if (!tab || !tab.url) { info.textContent = 'No active tab'; return; }
  const url = new URL(tab.url);
  const domain = (url.hostname.split('.').slice(-2)).join('.');

  const store = await new Promise(r=>chrome.storage.local.get(['settings','domains'], r));
  const settings = store.settings || {};
  const domains = store.domains || {};
  const entry = domains[domain] || {};

  status.textContent = settings.enabled ? 'ImpulseBlocker is ON' : 'ImpulseBlocker is OFF';
  info.innerHTML = `<div><strong>${domain}</strong></div><div>Next unlock: ${entry.firstAttemptTs ? new Date(entry.firstAttemptTs + ((settings.delayHours||24)*3600*1000)).toLocaleString() : '—'}</div>`;

  document.getElementById('togglePause').addEventListener('click', async () => {
    // snooze non-checkout for 1 hour
    const domainsStore = store.domains || {};
    const d = domainsStore[domain] || {};
    d.snoozeUntilTs = Date.now() + 3600*1000;
    domainsStore[domain] = d;
    await new Promise(r=>chrome.storage.local.set({ domains: domainsStore }, r));
    window.close();
  });

  document.getElementById('openSettings').addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  // last blocked attempts (collect across domains)
  const list = document.getElementById('lastBlocked');
  const items = [];
  for (const k of Object.keys(domains || {})) {
    const e = domains[k];
    if (e.lastBlockedTs) items.push({ domain: k, ts: e.lastBlockedTs });
  }
  items.sort((a,b)=>b.ts-a.ts);
  list.innerHTML = items.slice(0,5).map(it=>`<li>${it.domain} — ${new Date(it.ts).toLocaleString()}</li>`).join('') || '<li>None</li>';
}

document.addEventListener('DOMContentLoaded', init);
