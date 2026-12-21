import { PIN_RE, USERNAME_RE, isGuessablePin, pairingLink, tokenFromPairingLink } from '../childLink';

describe('child login helpers', () => {
  it('round-trips a pairing token through the QR link', () => {
    const token = 'abcDEF123_-abcDEF123_-abcDEF123_-abcDEF12345';
    expect(tokenFromPairingLink(pairingLink(token))).toBe(token);
  });
  it('rejects anything that is not a Jariya pairing link', () => {
    for (const s of ['https://evil.example/pair?t=abcdefghijklmnopqrstuvwxyz', 'jariya://pair?t=short', 'jariya://other?t=abcdefghijklmnopqrstuvwxyz', '', 'jariya://pair?t=abcdefghijklmnopqrstuvwxyz&x=1'])
      expect(tokenFromPairingLink(s)).toBeNull();
  });
  it('validates usernames and PINs like the server', () => {
    expect(USERNAME_RE.test('star_1')).toBe(true);
    expect(USERNAME_RE.test('ab')).toBe(false);
    expect(USERNAME_RE.test('Star')).toBe(false);
    expect(PIN_RE.test('123456')).toBe(true);
    expect(PIN_RE.test('12345')).toBe(false);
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
