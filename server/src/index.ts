import { loadConfig } from './config.js';
import { buildApp, type AppDeps } from './app.js';
import { createContentDeps } from './content/index.js';
import { Db } from './db/db.js';
import { createSupabaseVerifier } from './auth/verifier.js';
import { SupabaseAuthAdmin } from './auth/supabaseAdmin.js';
import { LogMailer, SmtpMailer, type Mailer } from './email/mailer.js';
import { LocalChatClient } from './llm/localChatClient.js';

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

// "Explain this word": the model runs on our own host, so no word data leaves the deployment.
const llm = config.LLM_BASE_URL
  ? new LocalChatClient({
      baseUrl: config.LLM_BASE_URL,
      model: config.LLM_MODEL,
      apiKey: config.LLM_API_KEY,
    })
  : null;

const app = await buildApp({ config, content, userData, roots: db ? { db } : null, llm });
if (!llm) app.log.warn('LLM_BASE_URL not set: word explanations are disabled');
if (!content) app.log.warn('QF_CLIENT_ID/QF_CLIENT_SECRET not set: /v1/content is disabled');
if (!userData) app.log.warn('Database/Supabase not configured: account routes are disabled');
app.addHook('onClose', async () => db?.close());

try {
  await app.listen({ host: config.HOST, port: config.PORT });
  // Load the model now, so the first person to tap "Explain" does not wait for it (about a minute
  // on a CPU). A failure only means the model is not up yet; the first request will say so.
  llm
    ?.chat([{ role: 'user', content: 'hi' }], { maxTokens: 1 })
    .then(() => app.log.info('word explanation model is loaded'))
    .catch((err: Error) => app.log.warn({ err: err.message }, 'could not warm the explanation model'));
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
