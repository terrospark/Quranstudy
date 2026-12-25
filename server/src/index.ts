import { loadConfig } from './config.js';
import { buildApp, type AppDeps } from './app.js';
import { createContentCopy, createContentDeps } from './content/index.js';
import { createSearchDeps } from './search/index.js';
import { Db } from './db/db.js';
import { createSupabaseVerifier } from './auth/verifier.js';
import { SupabaseAuthAdmin } from './auth/supabaseAdmin.js';
import { AppleSignInRevoker } from './auth/appleRevoke.js';
import { LogMailer, SmtpMailer, type Mailer } from './email/mailer.js';

const config = loadConfig();
const content = createContentDeps(config);
const search = createSearchDeps(config);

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
    ...(config.APPLE_TEAM_ID && config.APPLE_KEY_ID && config.APPLE_PRIVATE_KEY
      ? {
          appleRevoker: new AppleSignInRevoker({
            teamId: config.APPLE_TEAM_ID,
            keyId: config.APPLE_KEY_ID,
            privateKey: config.APPLE_PRIVATE_KEY,
            clientId: config.APPLE_CLIENT_ID,
          }),
        }
      : {}),
    publicBaseUrl: config.PUBLIC_BASE_URL,
    policyVersion: config.PRIVACY_POLICY_VERSION,
  };
}

// Load the single active algorithm version (spec §22) before serving requests.
if (db) {
  const { loadActiveAlgorithmConfig, setActiveAlgorithmConfig } =
    await import('./progress/algorithmConfigStore.js');
  setActiveAlgorithmConfig(await db.asService((q) => loadActiveAlgorithmConfig(q)));
}
const copy = createContentCopy(config, db);
if (content) content.copy = copy;
const app = await buildApp({ config, content, search, userData, roots: db ? { db } : null });
if (db) {
  const { getActiveAlgorithmConfig } = await import('./progress/algorithmConfigStore.js');
  app.log.info(
    { algorithm_version: getActiveAlgorithmConfig().algorithm_version },
    'algorithm configuration loaded',
  );
}
if (!content) app.log.warn('QF_CLIENT_ID/QF_CLIENT_SECRET not set: /v1/content is disabled');
if (!search) app.log.warn('QF_CLIENT_ID/QF_CLIENT_SECRET not set: /v1/search is disabled');
if (!userData) app.log.warn('Database/Supabase not configured: account routes are disabled');
if (userData && !userData.appleRevoker)
  app.log.warn(
    'APPLE_TEAM_ID/APPLE_KEY_ID/APPLE_PRIVATE_KEY not set: Sign in with Apple is not revoked on account deletion',
  );
if (config.QF_SYNC_ENABLED && !copy)
  app.log.warn('QF_SYNC_ENABLED needs a database and Quran Foundation credentials: reading live');
copy?.start(app.log);
app.addHook('onClose', async () => {
  copy?.stop();
  await db?.close();
});

try {
  await app.listen({ host: config.HOST, port: config.PORT });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
