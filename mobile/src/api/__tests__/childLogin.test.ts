import { PIN_RE, SIGN_IN_NAME_MAX, isEmail, isGuessablePin, isSignInName, pairingLink, tidySignInName, tokenFromPairingLink } from '../childLink';

describe('child login helpers', () => {
  it('round-trips a pairing token through the QR link', () => {
    const token = 'abcDEF123_-abcDEF123_-abcDEF123_-abcDEF12345';
    expect(tokenFromPairingLink(pairingLink(token))).toBe(token);
  });
  it('rejects anything that is not a Jariya pairing link', () => {
    for (const s of ['https://evil.example/pair?t=abcdefghijklmnopqrstuvwxyz', 'jariya://pair?t=short', 'jariya://other?t=abcdefghijklmnopqrstuvwxyz', '', 'jariya://pair?t=abcdefghijklmnopqrstuvwxyz&x=1'])
      expect(tokenFromPairingLink(s)).toBeNull();
  });
  it('validates PINs like the server', () => {
    expect(PIN_RE.test('123456')).toBe(true);
    expect(PIN_RE.test('12345')).toBe(false);
  });
  it('tidies a sign-in name: inner runs of spaces collapse, the ends are trimmed, capitals stay', () => {
    expect(tidySignInName('  Yusuf   Ali ')).toBe('Yusuf Ali');
    expect(tidySignInName('A\t\nB')).toBe('A B');
  });
  it.each(['Yusuf Ali', 'يوسف', 'Ɗan Ƙwarya', 'a', 'x_y', ' Ada '])('accepts the sign-in name %p', (n) =>
    expect(isSignInName(n)).toBe(true),
  );
  it('refuses an empty name, a blank one, and one over 30 characters', () => {
    expect(SIGN_IN_NAME_MAX).toBe(30);
    expect(isSignInName('')).toBe(false);
    expect(isSignInName('   ')).toBe(false);
    expect(isSignInName('a'.repeat(30))).toBe(true);
    expect(isSignInName('a'.repeat(31))).toBe(false);
    expect(isSignInName('ي'.repeat(30))).toBe(true);
    expect(isSignInName('😀'.repeat(31))).toBe(false);
  });
  it('checks an email loosely: one @, something before it, a dot after it', () => {
    for (const e of ['a@b.co', ' Mum@Example.com ']) expect(isEmail(e)).toBe(true);
    for (const e of ['', 'a', 'a@b', 'a@@b.co', '@b.co', 'a@.co', 'a@b.', 'a b@c.de']) expect(isEmail(e)).toBe(false);
  });
  // The same list as the server's isGuessablePin (server/src/child/routes.ts), which stays the judge.
  it.each(['111111', '000000', '123456', '654321', '012345', '121212', '123123', '112233'])(
    'calls %s easy to guess',
    (pin) => expect(isGuessablePin(pin)).toBe(true),
  );
  it.each(['905318', '482915', '246810', '135790', '122345'])('lets %s through', (pin) =>
    expect(isGuessablePin(pin)).toBe(false),
  );
});
