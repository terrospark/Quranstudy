import { loadConfig } from './config.js';
import { buildApp, type AppDeps } from './app.js';
import { createContentDeps } from './content/index.js';
import { Db } from './db/db.js';
import { createSupabaseVerifier } from './auth/verifier.js';
import { SupabaseAuthAdmin } from './auth/supabaseAdmin.js';
import { LogMailer, SmtpMailer, type Mailer } from './email/mailer.js';
import { OpenRouterClient } from './llm/openRouterClient.js';

const config = loadConfig();
const content = createContentDeps(config);

let userData: AppDeps['userData'] = null;
const verifyToken = createSupabaseVerifier({
  supabaseUrl: config.SUPABASE_URL,
  jwtSecret: config.SUPABASE_JWT_SECRET,
});
let db: Db | null = null;
if (config.DATABASE_URL && verifyToken && config.SUPABASE_URL && config.SUPABASE_SERVICE_ROLE_KEY) {
  db = Db.fromUrl(config.DATABASE_URL);
  let mailer: Mailer;
  if (config.SMTP_URL) {
    mailer = new SmtpMailer(config.SMTP_URL, config.EMAIL_FROM);
  } else if (config.NODE_ENV === 'production') {
    throw new Error('SMTP_URL is required in production (consent emails)');
  } else {
    // eslint-disable-next-line no-console
    mailer = new LogMailer((m) => console.log(m));
  }
  userData = {
    db,
    mailer,
    verifyToken,
    authAdmin: new SupabaseAuthAdmin(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY),
    publicBaseUrl: config.PUBLIC_BASE_URL,
    policyVersion: config.PRIVACY_POLICY_VERSION,
  };
}

// "Explain this word": only reference data is sent, to providers that do not store prompts (PRIVACY.md).
const llm = config.OPENROUTER_API_KEY
  ? Object.assign(
      new OpenRouterClient({
        apiKey: config.OPENROUTER_API_KEY,
        baseUrl: config.OPENROUTER_BASE_URL,
        model: config.OPENROUTER_MODEL,
        fallbackModels: config.OPENROUTER_FALLBACK_MODELS,
        dataCollection: config.OPENROUTER_DATA_COLLECTION,
        appName: 'Jariya',
      }),
      { model: config.OPENROUTER_MODEL },
    )
  : null;

const app = await buildApp({ config, content, userData, roots: db ? { db } : null, llm });
if (!llm) app.log.warn('OPENROUTER_API_KEY not set: word explanations are disabled');
if (!content) app.log.warn('QF_CLIENT_ID/QF_CLIENT_SECRET not set: /v1/content is disabled');
if (!userData) app.log.warn('Database/Supabase not configured: account routes are disabled');
app.addHook('onClose', async () => db?.close());

try {
  await app.listen({ host: config.HOST, port: config.PORT });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
