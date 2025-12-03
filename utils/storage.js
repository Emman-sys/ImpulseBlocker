export function getLocal(key) {
  return new Promise((resolve) => chrome.storage.local.get([key], (res) => resolve(res[key])));
}

export function setLocal(obj) {
  return new Promise((resolve) => chrome.storage.local.set(obj, () => resolve()));
}
