import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { loadConfig } from '../../src/config.js';
import { AuthError, type TokenVerifier } from '../../src/auth/verifier.js';
import type { Email } from '../../src/email/mailer.js';
import type { QuranMeta } from '../../src/progress/quranMeta.js';
import type { Db } from '../../src/db/db.js';
import type { GrammarBank, GrammarItem } from '../../src/grammar/bank.js';

export const USER_A = { id: '00000000-0000-4000-8000-00000000000a', email: 'a@example.org' };
export const USER_B = { id: '00000000-0000-4000-8000-00000000000b', email: 'b@example.org' };

/** Test tokens look like "test:<uuid>:<email>". */
export const fakeVerifier: TokenVerifier = async (token) => {
  const [kind, id, email] = token.split(':');
  if (kind !== 'test' || !id) throw new AuthError('bad token');
  return { id, email: email ?? null };
};

export const auth = (u: { id: string; email: string }) => ({
  authorization: `Bearer test:${u.id}:${u.email}`,
});

let deviceCounter = 0;
/** Fake device logins: ids look like real users and the token is the usual "test:<id>:" form. */
export const deviceUserId = (n: number) =>
  `00000000-0000-4000-8000-0000000d${n.toString(16).padStart(4, '0')}`;

export async function buildUserDataApp(
  db: Db,
  opts: {
    now?: () => Date;
    meta?: QuranMeta | null;
    grammarBank?: GrammarBank;
    grammarCorpus?: { get(): Promise<GrammarItem[]> };
    /** Fake Apple revoke: records each code; throws when `failApple` is set. */
    failApple?: boolean;
    /** Extra environment for loadConfig, e.g. TRUST_PROXY. */
    env?: Record<string, string>;
  } = {},
) {
  const appleCodes: string[] = [];
  const sent: Email[] = [];
  const deletedUsers: string[] = [];
  const app: FastifyInstance = await buildApp({
    config: loadConfig({ NODE_ENV: 'test', RATE_LIMIT_PER_MINUTE: '10000', ...opts.env }),
    content: null,
    ...(opts.meta !== undefined ? { meta: opts.meta } : {}),
    ...(opts.grammarBank ? { grammarBank: opts.grammarBank } : {}),
    ...(opts.grammarCorpus ? { grammarCorpus: opts.grammarCorpus } : {}),
    userData: {
      db,
      verifyToken: fakeVerifier,
      mailer: { send: async (e) => void sent.push(e) },
      authAdmin: {
        deleteUser: async (id) => void deletedUsers.push(id),
        createDeviceSession: async () => {
          const userId = deviceUserId(++deviceCounter);
          return {
            userId,
            accessToken: `test:${userId}:`,
            refreshToken: `r-${userId}`,
            expiresIn: 3600,
          };
        },
      },
      appleRevoker: {
        revokeWithCode: async (code) => {
          appleCodes.push(code);
          if (opts.failApple) throw new Error('Apple said no');
        },
      },
      publicBaseUrl: 'https://api.jariya.test',
      policyVersion: 'test-v1',
      ...(opts.now ? { now: opts.now } : {}),
    },
  });
  return { app, sent, deletedUsers, appleCodes };
}

export function tokenFromEmail(email: Email): string {
  const m = /token=([A-Za-z0-9_-]+)/.exec(email.text);
  if (!m) throw new Error('no token in email');
  return m[1]!;
}

/** Confirms consent as the parent does: open the emailed link, then press the button. */
export async function confirmConsent(app: FastifyInstance, email: Email) {
  const token = tokenFromEmail(email);
  await app.inject(`/v1/consent/confirm?token=${token}`);
  return app.inject({
    method: 'POST',
    url: '/v1/consent/confirm',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    payload: `token=${token}`,
  });
}
