import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { ContentCache } from '../cache/contentCache.js';
import type { ServerClient } from '@quranjs/api/server';

type SearchQuery = {
  q: string;
  translationId: number;
  page: number;
};

type SearchResult = Awaited<ReturnType<ServerClient['search']['v1']['query']>>;

export interface SearchRouteDeps {
  search: (query: SearchQuery) => Promise<SearchResult>;
  cache: ContentCache;
}

const parseSearchQuery = z
  .object({
    q: z.string().trim().min(1).max(200),
    translation_id: z.coerce.number().int().positive().max(100000),
    page: z.coerce.number().int().min(1).max(1000).default(1),
  })
  .strict();

export async function searchRoutes(app: FastifyInstance, deps: SearchRouteDeps | null | undefined) {
  app.get('/', async (req, reply) => {
    if (!deps) {
      return reply.status(503).send({
        error: { code: 'search_not_configured', message: 'Quran search is not configured' },
      });
    }

    const parsed = parseSearchQuery.safeParse(req.query);
    if (!parsed.success) {
      throw app.httpErrors.badRequest(parsed.error.issues.map((issue) => issue.message).join('; '));
    }

    const query: SearchQuery = {
      q: parsed.data.q,
      translationId: parsed.data.translation_id,
      page: parsed.data.page,
    };
    const cacheKey = `quran-search:${JSON.stringify(query)}`;

    try {
      const { value, remainingSeconds } = await deps.cache.getOrLoad(cacheKey, () =>
        deps.search(query),
      );
      void reply.header('cache-control', `public, max-age=${remainingSeconds}`);
      return value;
    } catch {
      return reply.status(502).send({
        error: { code: 'upstream_error', message: 'Quran search is temporarily unavailable' },
      });
    }
  });
}
