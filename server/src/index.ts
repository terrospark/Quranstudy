import { loadConfig } from './config.js';
import { buildApp } from './app.js';
import { createContentDeps } from './content/index.js';

const config = loadConfig();
const content = createContentDeps(config);
const app = await buildApp({ config, content });
if (!content) app.log.warn('QF_CLIENT_ID/QF_CLIENT_SECRET not set: /v1/content is disabled');

try {
  await app.listen({ host: config.HOST, port: config.PORT });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
