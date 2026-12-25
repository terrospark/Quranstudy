import { z } from 'zod';
import { parseProxyTrust, proxyTrust } from './proxyTrust.js';

/** Quran Foundation Developer Terms: API responses may be cached for at most 7 days. */
export const MAX_CONTENT_CACHE_TTL_SECONDS = 7 * 24 * 60 * 60;

const emptyToUndefined = (v: unknown) => (v === '' ? undefined : v);

/** An exact browser origin: `https://host[:port]`, or `http://localhost:<port>` for dev. */
function isAllowedOrigin(s: string): boolean {
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return false;
  }
  if (u.origin !== s) return false; // no path, trailing slash, credentials, query or default port
  if (u.protocol === 'https:') return true;
  return u.protocol === 'http:' && u.hostname === 'localhost' && u.port !== '';
}

const corsOrigins = z
  .string()
  .default('')
  .transform((v) =>
    v
      .split(',')
      .map((o) => o.trim())
      .filter((o) => o !== ''),
  )
  .pipe(
    z.array(
      z.string().refine(isAllowedOrigin, {
        message: 'must be an exact https:// origin, or http://localhost:<port>',
      }),
    ),
  );

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().int().positive().default(3000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

  // Quran Foundation (server-only secrets)
  QF_CLIENT_ID: z.preprocess(emptyToUndefined, z.string().optional()),
  QF_CLIENT_SECRET: z.preprocess(emptyToUndefined, z.string().optional()),
  QF_OAUTH_BASE_URL: z.url().default('https://oauth2.quran.foundation'),
  QF_CONTENT_BASE_URL: z.url().default('https://apis.quran.foundation/content/api/v4'),
  QF_SEARCH_BASE_URL: z.url().default('https://apis.quran.foundation/search'),
  /** legacy = request the `content` scope; granular = request content.*.read scopes. */
  QF_SCOPE_MODE: z.enum(['legacy', 'granular']).default('legacy'),
  /**
   * Keep the server's own copy of the Quran text through Content Sync, and answer from it. Needs
   * DATABASE_URL and the `content.sync.read` permission in the Developer Console.
   */
  QF_SYNC_ENABLED: z.preprocess(emptyToUndefined, z.stringbool().default(false)),
  CONTENT_CACHE_TTL_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .max(MAX_CONTENT_CACHE_TTL_SECONDS, 'Cache TTL may not exceed 7 days (QF Developer Terms)')
    .default(24 * 60 * 60),
  CONTENT_CACHE_MAX_ENTRIES: z.coerce.number().int().positive().default(5000),
  /** Size cap for each of the content and search caches, in megabytes of JSON. */
  CONTENT_CACHE_MAX_MB: z.coerce.number().int().positive().max(1024).default(32),
  // Supabase (Auth) + Postgres
  /** Direct Postgres connection string (Supabase: Project Settings → Database). */
  DATABASE_URL: z.preprocess(emptyToUndefined, z.string().optional()),
  SUPABASE_URL: z.preprocess(emptyToUndefined, z.url().optional()),
  /** Used only for the Auth admin API (deleting a user's login on account deletion). */
  SUPABASE_SERVICE_ROLE_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  /** Legacy HS256 JWT secret. If unset, tokens are verified against the project's JWKS. */
  SUPABASE_JWT_SECRET: z.preprocess(emptyToUndefined, z.string().optional()),

  /** Sign in with Apple key (.p8), used only to revoke Apple tokens on account deletion. */
  APPLE_TEAM_ID: z.preprocess(emptyToUndefined, z.string().optional()),
  APPLE_KEY_ID: z.preprocess(emptyToUndefined, z.string().optional()),
  APPLE_PRIVATE_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  APPLE_CLIENT_ID: z.string().default('org.alameenfoundation.jariya'),

  // Consent emails
  PUBLIC_BASE_URL: z.url().default('http://localhost:3000'),
  SMTP_URL: z.preprocess(emptyToUndefined, z.string().optional()),
  EMAIL_FROM: z.string().default('Jariya <no-reply@example.org>'),
  PRIVACY_POLICY_VERSION: z.string().default('2026-11-quran-lock'),

  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(120),

  /**
   * Proxies trusted to report the client's address in X-Forwarded-For, comma-separated:
   * addresses, CIDR ranges, `loopback` / `linklocal` / `uniquelocal`, or `unix` (see
   * src/proxyTrust.ts). Empty (the default) trusts none. Never list an address a client can
   * reach directly: it could then write its own X-Forwarded-For and pick its bucket.
   */
  TRUST_PROXY: z
    .string()
    .default('')
    .transform(parseProxyTrust)
    .refine(
      (entries) => {
        try {
          proxyTrust(entries);
          return true;
        } catch {
          return false;
        }
      },
      { message: 'must be addresses, CIDR ranges, loopback, linklocal, uniquelocal or unix' },
    ),

  /**
   * Where the foundation's copy of the Ḥiṣn al-Muslim recordings is served from, one
   * `<id>.mp3` per dhikr. Unset = the app offers no adhkar audio.
   */
  ADHKAR_AUDIO_BASE_URL: z.preprocess(
    emptyToUndefined,
    z
      .url()
      .refine((u) => u.startsWith('https://'), { message: 'must be an https:// URL' })
      .optional(),
  ),

  /**
   * Geoapify key for the mosque finder: a paid-for service over OpenStreetMap, asked first. Empty =
   * only the Overpass servers below. The free plan needs its name shown beside the list.
   */
  GEOAPIFY_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),

  /**
   * Overpass (OpenStreetMap) servers for the mosque finder, comma-separated, asked in order.
   * The main server, overpass-api.de, asks apps not to rely on it.
   */
  OVERPASS_URLS: z
    .preprocess(
      emptyToUndefined,
      z.string().default('https://overpass.private.coffee/api/interpreter'),
    )
    .transform((v) =>
      v
        .split(',')
        .map((u) => u.trim())
        .filter((u) => u !== ''),
    )
    .pipe(z.array(z.url({ protocol: /^https$/ }))),
  /** How the mosque finder names itself to those servers. They ask for a contact in it. */
  OVERPASS_USER_AGENT: z.preprocess(emptyToUndefined, z.string().default('mosque-finder/1.0')),

  /** Browser origins allowed to call the API (comma-separated, exact match). Empty = none. */
  CORS_ORIGINS: corsOrigins,
});

export type Config = z.infer<typeof envSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid configuration: ${issues}`);
  }
  return parsed.data;
}
