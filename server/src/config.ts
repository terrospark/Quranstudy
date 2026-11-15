import { z } from 'zod';

/** Quran Foundation Developer Terms: API responses may be cached for at most 7 days. */
export const MAX_CONTENT_CACHE_TTL_SECONDS = 7 * 24 * 60 * 60;

const emptyToUndefined = (v: unknown) => (v === '' ? undefined : v);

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
  /** legacy = request the `content` scope; granular = request content.*.read scopes. */
  QF_SCOPE_MODE: z.enum(['legacy', 'granular']).default('legacy'),
  CONTENT_CACHE_TTL_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .max(MAX_CONTENT_CACHE_TTL_SECONDS, 'Cache TTL may not exceed 7 days (QF Developer Terms)')
    .default(24 * 60 * 60),
  CONTENT_CACHE_MAX_ENTRIES: z.coerce.number().int().positive().default(5000),

  // Self-hosted model server for "Explain this word" (docs/self-hosting-llm.md).
  /** Root of the OpenAI-compatible API, e.g. http://127.0.0.1:11434/v1 (Ollama). Empty = off. */
  LLM_BASE_URL: z.preprocess(emptyToUndefined, z.url().optional()),
  LLM_MODEL: z.string().default('qwen2.5:7b-instruct'),
  /** Only when the local server is fronted by something that checks a token. */
  LLM_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  /** Generation is slow on a CPU-only host, so this is generous; the client aborts the call. */
  LLM_TIMEOUT_MS: z.coerce.number().int().positive().default(60_000),

  // Supabase (Auth) + Postgres
  /** Direct Postgres connection string (Supabase: Project Settings → Database). */
  DATABASE_URL: z.preprocess(emptyToUndefined, z.string().optional()),
  SUPABASE_URL: z.preprocess(emptyToUndefined, z.url().optional()),
  /** Used only for the Auth admin API (deleting a user's login on account deletion). */
  SUPABASE_SERVICE_ROLE_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  /** Legacy HS256 JWT secret. If unset, tokens are verified against the project's JWKS. */
  SUPABASE_JWT_SECRET: z.preprocess(emptyToUndefined, z.string().optional()),

  // Consent emails
  PUBLIC_BASE_URL: z.url().default('http://localhost:3000'),
  SMTP_URL: z.preprocess(emptyToUndefined, z.string().optional()),
  EMAIL_FROM: z.string().default('Jariya <no-reply@example.org>'),
  PRIVACY_POLICY_VERSION: z.string().default('2026-11-draft'),

  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(120),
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
