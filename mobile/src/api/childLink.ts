// Pure helpers (no network or storage), so they are cheap to test.
/** A sign-in name is free text: any letters, spaces, any language. Only the length is limited. */
export const SIGN_IN_NAME_MAX = 30;
/** Inner runs of spaces collapse and the ends are trimmed, as the server does. */
export const tidySignInName = (t: string) => t.replace(/\s+/g, ' ').trim();
export const isSignInName = (t: string) => {
  const n = [...tidySignInName(t)].length;
  return n >= 1 && n <= SIGN_IN_NAME_MAX;
};
/** Loose on purpose (the server is the judge): one @, something before it, a dot after it. */
export const isEmail = (t: string) => /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(t.trim());
export const PIN_RE = /^\d{6}$/;

/**
 * The PINs guessed first: one digit repeated, a run up or down, a repeated pair or triple. The
 * same list as the server's `isGuessablePin` (server/src/child/routes.ts), which stays the judge:
 * this only lets the screen say so before the PIN is sent. Existing PINs are never checked with it.
 */
export function isGuessablePin(pin: string): boolean {
  const d = [...pin].map(Number);
  const steps = d.slice(1).map((x, i) => x - d[i]!);
  if (steps.every((s) => s === 0)) return true; // 111111
  if (steps.every((s) => s === 1) || steps.every((s) => s === -1)) return true; // 123456, 654321
  if (/^(\d\d)\1\1$/.test(pin)) return true; // 121212
  if (/^(\d\d\d)\1$/.test(pin)) return true; // 123123
  if (/^(\d)\1(\d)\2(\d)\3$/.test(pin)) return true; // 112233
  return false;
}

/** What the QR code carries. The child's phone only accepts this exact shape. */
export const pairingLink = (token: string) => `jariya://pair?t=${encodeURIComponent(token)}`;
export function tokenFromPairingLink(data: string): string | null {
  const m = /^jariya:\/\/pair\?t=([A-Za-z0-9_%-]{20,100})$/.exec(data.trim());
  return m ? decodeURIComponent(m[1]!) : null;
}
