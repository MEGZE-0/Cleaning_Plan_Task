export function parseQrToken(raw: string): string | null {
  const value = raw.trim();
  const token = value.startsWith('CPM:') ? value.slice(4).trim() : value;
  return /^[A-Za-z0-9_-]{32,256}$/.test(token) ? token : null;
}
