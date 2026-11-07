import Fastify, { type FastifyInstance } from 'fastify';
import sensible from '@fastify/sensible';
import rateLimit from '@fastify/rate-limit';
import type { Config } from './config.js';
import { contentRoutes, type ContentRouteDeps } from './content/routes.js';

export interface AppDeps {
  config: Config;
  /** Quran Foundation content proxy. null = credentials not configured. */
  content?: ContentRouteDeps | null;
}

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const { config } = deps;
  const app = Fastify({
    logger:
      config.NODE_ENV === 'test'
        ? false
        : {
            level: config.LOG_LEVEL,
            // Never log request bodies, auth headers or query strings that could carry tokens.
            redact: ['req.headers.authorization', 'req.headers.cookie'],
          },
  });

  await app.register(sensible);
  await app.register(rateLimit, { max: config.RATE_LIMIT_PER_MINUTE, timeWindow: '1 minute' });

  app.setErrorHandler(
    (err: { statusCode?: number; code?: string; message: string }, req, reply) => {
      const status = err.statusCode && err.statusCode >= 400 ? err.statusCode : 500;
      if (status >= 500) req.log.error({ err }, 'request failed');
      void reply.status(status).send({
        error: {
          code: err.code ?? (status >= 500 ? 'internal_error' : 'bad_request'),
          message: status >= 500 ? 'Something went wrong' : err.message,
        },
      });
    },
  );

  app.get('/health', async () => ({ status: 'ok' }));

  const content = deps.content;
  await app.register(
    async (scope) => {
      if (content) {
        await contentRoutes(scope, content);
      } else {
        scope.all('/*', async (_req, reply) =>
          reply.status(503).send({
            error: { code: 'content_not_configured', message: 'Quran content is not configured' },
          }),
        );
      }
    },
    { prefix: '/v1/content' },
  );

  return app;
}
