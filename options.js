function $(id){return document.getElementById(id)}

async function load() {
  const s = await new Promise(r=>chrome.storage.local.get(['settings','domains'], r));
  const settings = s.settings || {};
  $('enabled').value = settings.enabled===false? 'false':'true';
  $('delay').value = settings.delayHours || 24;
  $('allowlist').value = (settings.allowlist||[]).join('\n');
  $('blocklist').value = (settings.blocklist||[]).join('\n');
  $('patterns').value = (settings.patterns||[]).join('\n');
  $('overrideEnabled').value = settings.override && settings.override.enabled === false ? 'false' : 'true';
  $('passphrase').value = (settings.override && settings.override.passphrase) || 'I will reconsider this purchase';
  $('waitMinutes').value = (settings.override && settings.override.waitMinutes) || 2;
}

async function save() {
  const settings = {
    enabled: $('enabled').value === 'true',
    delayHours: Number($('delay').value) || 24,
    allowlist: $('allowlist').value.split(/\s+/).filter(Boolean),
    blocklist: $('blocklist').value.split(/\s+/).filter(Boolean),
    patterns: $('patterns').value.split(/[\n,]+/).map(s=>s.trim()).filter(Boolean),
    override: { enabled: $('overrideEnabled').value === 'true', passphrase: $('passphrase').value, waitMinutes: Number($('waitMinutes').value) || 2 }
  };
  await new Promise(r=>chrome.storage.local.set({ settings }, r));
  alert('Settings saved');
}

async function exportJSON() {
  const data = await new Promise(r=>chrome.storage.local.get(null, r));
  const blob = new Blob([JSON.stringify(data, null, 2)], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'impulseblocker-export.json'; a.click(); URL.revokeObjectURL(url);
}

function importJSONFile(file) {
  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const obj = JSON.parse(e.target.result);
      await new Promise(r=>chrome.storage.local.set(obj, r));
      alert('Import complete');
      load();
    } catch (err) { alert('Invalid JSON'); }
  };
  reader.readAsText(file);
}

async function clearData() {
  if (!confirm('Clear all domain timestamps and reset settings to defaults?')) return;
  await new Promise(r=>chrome.storage.local.set({ domains: {}, pendingInterstitial: null, settings: null }, r));
  alert('Cleared');
  load();
}

document.addEventListener('DOMContentLoaded', () => {
  load();
  $('save').addEventListener('click', save);
  $('export').addEventListener('click', exportJSON);
  $('import').addEventListener('click', () => $('importFile').click());
  $('importFile').addEventListener('change', (e)=> importJSONFile(e.target.files[0]));
  $('clearData').addEventListener('click', clearData);
});
