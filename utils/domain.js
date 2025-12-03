// Lightweight domain helper. For robust eTLD+1 detection, use a public suffix list.
export function etldPlusOne(hostname) {
  if (!hostname) return hostname;
  const parts = hostname.split('.');
  if (parts.length <= 2) return hostname;
  return parts.slice(-2).join('.');
}

export function normalizeUrl(url) {
  try { return new URL(url).toString(); } catch(e) { return url; }
}
