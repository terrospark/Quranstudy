// Pure helpers (no network or storage), so they are cheap to test.
export const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
export const PIN_RE = /^\d{6}$/;

/** What the QR code carries. The child's phone only accepts this exact shape. */
export const pairingLink = (token: string) => `jariya://pair?t=${encodeURIComponent(token)}`;
export function tokenFromPairingLink(data: string): string | null {
  const m = /^jariya:\/\/pair\?t=([A-Za-z0-9_%-]{20,100})$/.exec(data.trim());
  return m ? decodeURIComponent(m[1]!) : null;
}
