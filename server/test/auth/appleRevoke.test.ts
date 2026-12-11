import { generateKeyPairSync } from 'node:crypto';
import { decodeProtectedHeader, importSPKI, jwtVerify } from 'jose';
import { describe, expect, it } from 'vitest';
import { AppleSignInRevoker } from '../../src/auth/appleRevoke.js';
import { createFakeFetch, json } from '../helpers/fakeFetch.js';

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const spki = publicKey.export({ type: 'spki', format: 'pem' }).toString();
const NOW = new Date('2026-12-11T10:00:00Z');

const revoker = (fetchFn: typeof fetch, key = pem) =>
  new AppleSignInRevoker({
    teamId: 'TEAM123456',
    keyId: 'KEY1234567',
    privateKey: key,
    clientId: 'org.alameenfoundation.jariya',
    fetchFn,
    now: () => NOW,
  });

describe('AppleSignInRevoker', () => {
  it('signs a client secret Apple accepts: ES256, kid, team, bundle id, 5 minutes', async () => {
    const secret = await revoker(fetch).clientSecret();
    expect(decodeProtectedHeader(secret)).toEqual({ alg: 'ES256', kid: 'KEY1234567' });
    const { payload } = await jwtVerify(secret, await importSPKI(spki, 'ES256'), {
      currentDate: NOW,
      audience: 'https://appleid.apple.com',
      issuer: 'TEAM123456',
      subject: 'org.alameenfoundation.jariya',
    });
    expect(payload.exp! - payload.iat!).toBe(300);
  });

  it('accepts a key pasted with literal \\n (one-line env var)', async () => {
    const oneLine = pem.trim().replace(/\n/g, '\\n');
    await expect(revoker(fetch, oneLine).clientSecret()).resolves.toMatch(/^ey/);
  });

  it('trades the code for a refresh token, then revokes that token', async () => {
    const { fetch: f, calls } = createFakeFetch((req) =>
      req.url.endsWith('/auth/token')
        ? json({ access_token: 'at', refresh_token: 'rt' })
        : new Response(null, { status: 200 }),
    );
    await revoker(f).revokeWithCode('code-1');
    expect(calls.map((c) => c.url)).toEqual([
      'https://appleid.apple.com/auth/token',
      'https://appleid.apple.com/auth/revoke',
    ]);
    const token = new URLSearchParams(calls[0]!.body);
    expect(token.get('grant_type')).toBe('authorization_code');
    expect(token.get('code')).toBe('code-1');
    expect(token.get('client_id')).toBe('org.alameenfoundation.jariya');
    expect(token.get('client_secret')).toMatch(/^ey/);
    const revoke = new URLSearchParams(calls[1]!.body);
    expect(revoke.get('token')).toBe('rt');
    expect(revoke.get('token_type_hint')).toBe('refresh_token');
    expect(calls[1]!.headers['content-type']).toBe('application/x-www-form-urlencoded');
  });

  it('fails when Apple rejects the code, without calling revoke', async () => {
    const { fetch: f, calls } = createFakeFetch(() => json({ error: 'invalid_grant' }, 400));
    await expect(revoker(f).revokeWithCode('old')).rejects.toThrow(/HTTP 400/);
    expect(calls).toHaveLength(1);
  });

  it('fails when the revoke call fails', async () => {
    const { fetch: f } = createFakeFetch((req) =>
      req.url.endsWith('/auth/token') ? json({ refresh_token: 'rt' }) : json({}, 500),
    );
    await expect(revoker(f).revokeWithCode('c')).rejects.toThrow(/revoke failed with HTTP 500/);
  });
});
