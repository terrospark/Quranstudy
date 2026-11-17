import { createReadStream, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { FastifyInstance } from 'fastify';

const MAX_PAGE = 604;
const CACHE_CONTROL = 'public, max-age=31536000, immutable';

function defaultDataDir() {
  const fromRepoRoot = resolve(process.cwd(), 'server/data/mushaf');
  const fromServerRoot = resolve(process.cwd(), 'data/mushaf');
  return existsSync(fromRepoRoot) || !existsSync(fromServerRoot) ? fromRepoRoot : fromServerRoot;
}

function pagePath(dataDir: string, n: string) {
  if (!/^[1-9]\d*$/.test(n)) return null;
  const page = Number(n);
  return Number.isSafeInteger(page) && page <= MAX_PAGE
    ? resolve(dataDir, 'pages', `${String(page).padStart(3, '0')}.jpg`)
    : null;
}

export async function mushafRoutes(app: FastifyInstance, configuredDir?: string) {
  const dataDir = configuredDir ?? defaultDataDir();
  app.get<{ Params: { n: string } }>('/mushaf/pages/:n.jpg', async (request, reply) => {
    const file = pagePath(dataDir, request.params.n);
    if (!file || !existsSync(file)) return reply.status(404).send();
    reply.type('image/jpeg').header('cache-control', CACHE_CONTROL);
    return reply.send(createReadStream(file));
  });

  app.get<{ Params: { n: string } }>('/mushaf/geometry/:n', async (request, reply) => {
    const page = request.params.n;
    const file = pagePath(dataDir, page);
    if (!file) return reply.status(404).send();
    const geometryFile = resolve(dataDir, 'geometry', `${String(Number(page)).padStart(3, '0')}.json`);
    if (!existsSync(geometryFile)) return reply.status(404).send();
    reply.type('application/json').header('cache-control', CACHE_CONTROL);
    return reply.send(createReadStream(geometryFile));
  });
}
