async function $(sel) { return document.querySelector(sel); }

function formatDuration(ms) {
  if (ms <= 0) return '00:00:00';
  const s = Math.floor(ms/1000);
  const h = Math.floor(s/3600); const m = Math.floor((s%3600)/60); const sec = s%60;
  return [h,m,sec].map(v=>String(v).padStart(2,'0')).join(':');
}

function formatLocalDateTime(ts) {
  try { return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(ts)); }
  catch(e){ return new Date(ts).toLocaleString(); }
}

async function loadPending() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['pendingInterstitial','settings','domains'], (res) => resolve(res));
  });
}

function closeWindowOrGoBack(originalUrl) {
  if (window.history.length > 1) {
    window.history.back();
  } else if (originalUrl) {
    window.location.href = originalUrl;
  }
}

async function init() {
  const data = await loadPending();
  const pending = data.pendingInterstitial;
  const settings = data.settings || {};
  if (!pending) {
    document.getElementById('timeRemaining').textContent = '—';
    return;
  }

  const until = pending.allowedAt;
  document.getElementById('unlockAt').textContent = formatLocalDateTime(until);

  const orig = pending.originalUrl;

  const tick = () => {
    const now = Date.now();
    const rem = until - now;
    document.getElementById('timeRemaining').textContent = formatDuration(rem);
    if (rem <= 0) {
      clearInterval(interval);
      document.getElementById('timeRemaining').textContent = 'Unlocked — you may proceed.';
    }
  };

  tick();
  const interval = setInterval(tick, 1000);

  $('#goBack').addEventListener('click', () => closeWindowOrGoBack(orig));
  $('#openProduct').addEventListener('click', () => { if (orig) window.location.href = orig; });
  $('#settings').addEventListener('click', () => { window.location.href = chrome.runtime.getURL('options.html'); });

  $('#snooze').addEventListener('click', async () => {
    // Snooze non-checkout warnings for 1 day
    const store = await new Promise(r => chrome.storage.local.get(['domains'], r));
    const domains = store.domains || {};
    const d = domains[pending.domain] || {};
    d.snoozeUntilTs = Date.now() + (24*3600*1000);
    domains[pending.domain] = d;
    await new Promise(r => chrome.storage.local.set({ domains }, r));
    alert('Snoozed non-checkout warnings for 1 day on ' + pending.domain);
  });

  // Override flow
  const startBtn = $('#startOverride');
  const passEl = $('#passphrase');
  const proceedBtn = $('#proceedOnce');
  const overrideTimerArea = $('#overrideTimerArea');
  let waitTimer = null;

  startBtn.addEventListener('click', async () => {
    const pass = passEl.value?.trim();
    if (!pass) { alert('Enter the passphrase'); return; }
    const s = (await new Promise(r=>chrome.storage.local.get(['settings'], r))).settings || {};
    const required = s.override?.passphrase || 'I will reconsider this purchase';
    const waitMinutes = (s.override && s.override.waitMinutes) || 2;
    if (pass !== required) { alert('Passphrase does not match.'); return; }

    // start countdown
    let remaining = waitMinutes * 60;
    overrideTimerArea.hidden = false;
    startBtn.disabled = true;
    proceedBtn.disabled = true;
    $('#overrideTimer').textContent = new Date(remaining * 1000).toISOString().substr(11,8);
    waitTimer = setInterval(() => {
      remaining -= 1;
      $('#overrideTimer').textContent = new Date(remaining * 1000).toISOString().substr(11,8);
      if (remaining <= 0) {
        clearInterval(waitTimer);
        proceedBtn.disabled = false;
      }
    }, 1000);

    proceedBtn.addEventListener('click', async () => {
      // Log override and proceed to original URL in this tab
      const domainsStore = (await new Promise(r=>chrome.storage.local.get(['domains'], r))).domains || {};
      const entry = domainsStore[pending.domain] || {};
      entry.overridesUsed = (entry.overridesUsed || 0) + 1;
      entry.lastOverrideTs = Date.now();
      domainsStore[pending.domain] = entry;
      await new Promise(r=>chrome.storage.local.set({ domains: domainsStore }, r));
      // proceed once: open original url
      if (pending.originalUrl) window.location.href = pending.originalUrl;
    });
  });
}

document.addEventListener('DOMContentLoaded', init);
