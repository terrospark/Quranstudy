import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';

const KEYLEN = 32;
const PARAMS = { N: 16384, r: 8, p: 1 };

function derive(pin: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCb(pin, salt, KEYLEN, PARAMS, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

/** Hashes a PIN as "scrypt$<salt>$<hash>" (base64url). */
export async function hashPin(pin: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(pin, salt);
  return `scrypt$${salt.toString('base64url')}$${key.toString('base64url')}`;
}

const DUMMY_SALT = Buffer.alloc(16, 7);

/**
 * Constant-time check. When nothing is stored it still does the same work, so the response time
 * does not reveal whether a username exists.
 */
export async function verifyPin(pin: string, stored: string | null | undefined): Promise<boolean> {
  const parts = stored?.split('$');
  if (!parts || parts.length !== 3 || parts[0] !== 'scrypt') {
    await derive(pin, DUMMY_SALT);
    return false;
  }
  const expected = Buffer.from(parts[2]!, 'base64url');
  const actual = await derive(pin, Buffer.from(parts[1]!, 'base64url'));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
