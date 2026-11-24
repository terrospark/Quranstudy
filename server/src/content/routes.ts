import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import type { ContentCache } from '../cache/contentCache.js';
import { UpstreamError, type QfContentClient } from '../qf/contentClient.js';
import { resolveAudioUrls } from './audioUrls.js';
import { versesToAudioFiles } from './recitationTimings.js';
import { toTafsir, TAFSIR_LANGUAGES, TAFSIR_LEVELS, TAFSIR_RESOURCES } from './tafsir.js';

export interface ContentRouteDeps {
  client: QfContentClient;
  cache: ContentCache;
  /** Public audio-source APIs use fixed hosts; injected separately for tests. */
  externalFetch?: typeof fetch;
}

// ---- Validation ------------------------------------------------------------------------------

const language = z
  .string()
  .regex(/^[a-z]{2,3}$/, 'language must be an ISO 639 code like "en"')
  .default('en');
const chapterId = z.coerce.number().int().min(1).max(114);
const juzNumber = z.coerce.number().int().min(1).max(30);
const pageNumber = z.coerce.number().int().min(1).max(604);
/**
 * Printed Mushaf layouts a page can be read from (Quran Foundation `mushaf` ids). Omitted means the
 * API default, the 604-page Madani print the page fonts are cut for. 7 is the 16-line IndoPak print.
 */
const MUSHAF_PAGE_COUNTS = { 1: 604, 7: 548 } as const;
const mushaf = z.coerce
  .number()
  .pipe(z.union([z.literal(1), z.literal(7)], { message: 'mushaf must be 1 or 7' }))
  .optional();
const verseKey = z
  .string()
  .regex(/^\d{1,3}:\d{1,3}$/, 'verse key must look like "2:255"')
  .refine((k) => {
    const [c, v] = k.split(':').map(Number);
    return c! >= 1 && c! <= 114 && v! >= 1 && v! <= 286;
  }, 'verse key out of range');
const resourceId = z.coerce.number().int().positive().max(100000);
const translationIds = z
  .string()
  .regex(/^\d+(,\d+){0,2}$/, 'translations must be up to 3 comma-separated ids')
  .optional();
const pagination = {
  page: z.coerce.number().int().min(1).max(1000).default(1),
  per_page: z.coerce.number().int().min(1).max(50).default(50),
};

const ALQURAN_CLOUD_BASE = 'https://api.alquran.cloud/v1';
const ALQURAN_CLOUD_AUDIO_HOST = 'cdn.islamic.network';
const ALQURAN_CLOUD_EDITIONS = [
  'ar.abdullahbasfar',
  'ar.ahmedajamy',
  'ar.hudhaify',
  'ar.ibrahimakhbar',
  'ar.mahermuaiqly',
  'ar.muhammadayyoub',
  'ar.muhammadjibreel',
  'ar.parhizgar',
  'ar.aymanswoaid',
] as const;
const alQuranCloudEditionSet: ReadonlySet<string> = new Set(ALQURAN_CLOUD_EDITIONS);

/** Fields Jariya needs for verse and word-by-word views. Fixed server-side. */
const VERSE_QUERY = {
  words: 'true',
  fields: 'text_uthmani,chapter_id',
  word_fields: 'text_uthmani,text_uthmani_tajweed,text_imlaei,text_indopak,code_v2,v2_page,verse_key,location,line_number,page_number',
  translation_fields: 'resource_name,language_name',
} as const;

function verseQuery(q: { language: string; translations?: string | undefined }) {
  return {
    ...VERSE_QUERY,
    language: q.language,
    ...(q.translations ? { translations: q.translations } : {}),
  };
}

// ---- Routes ----------------------------------------------------------------------------------

export async function contentRoutes(app: FastifyInstance, deps: ContentRouteDeps) {
  const { client, cache } = deps;
  const externalFetch = deps.externalFetch ?? fetch;

  async function proxy(
    reply: FastifyReply,
    path: string,
    query: Record<string, string> = {},
    transform: (body: unknown) => unknown = (b) => b,
    cacheVariant = '',
  ) {
    const key = `${client.buildUrl(path, query)}${cacheVariant ? `|${cacheVariant}` : ''}`;
    try {
      const { value, remainingSeconds } = await cache.getOrLoad(key, async () =>
        transform(resolveAudioUrls(await client.get(path, query))),
      );
      void reply.header('cache-control', `public, max-age=${remainingSeconds}`);
      return value;
    } catch (err) {
      if (err instanceof UpstreamError) {
        const status = err.status === 404 ? 404 : 502;
        return reply.status(status).send({
          error: {
            code: status === 404 ? 'not_found' : 'upstream_error',
            message: status === 404 ? 'Not found' : 'Quran content is temporarily unavailable',
          },
        });
      }
      throw err;
    }
  }

  const parse = <T extends z.ZodType>(schema: T, data: unknown): z.infer<T> => {
    const r = schema.safeParse(data);
    if (!r.success) {
      throw app.httpErrors.badRequest(r.error.issues.map((i) => i.message).join('; '));
    }
    return r.data;
  };

  async function alQuranCloudData(path: string): Promise<unknown> {
    const response = await externalFetch(`${ALQURAN_CLOUD_BASE}${path}`, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`AlQuranCloud returned ${response.status}`);
    const payload = (await response.json()) as { code?: unknown; data?: unknown };
    if (payload.code !== 200 || payload.data == null) throw new Error('Invalid AlQuranCloud response');
    return payload.data;
  }

  async function cachedExternal(
    reply: FastifyReply,
    key: string,
    loader: () => Promise<unknown>,
  ) {
    try {
      const result = await cache.getOrLoad(`alquran-cloud:${key}`, loader);
      void reply.header('cache-control', `public, max-age=${result.remainingSeconds}`);
      return result.value;
    } catch {
      return reply.status(502).send({
        error: {
          code: 'upstream_error',
          message: 'Additional recitations are temporarily unavailable',
        },
      });
    }
  }

  app.get('/alquran-cloud/reciters', async (_req, reply) =>
    cachedExternal(reply, 'reciters:ar:versebyverse', async () => {
      const editions = await alQuranCloudData(
        '/edition?format=audio&language=ar&type=versebyverse',
      );
      const reciters = Array.isArray(editions)
        ? editions.flatMap((item) => {
            if (typeof item !== 'object' || item === null) return [];
            const edition = item as Record<string, unknown>;
            const id = typeof edition.identifier === 'string' ? edition.identifier : '';
            if (!alQuranCloudEditionSet.has(id)) return [];
            const name =
              typeof edition.englishName === 'string' && edition.englishName.trim()
                ? edition.englishName.trim()
                : typeof edition.name === 'string'
                  ? edition.name
                  : id;
            return [{ id, name }];
          })
        : [];
      return { reciters };
    }),
  );

  app.get('/alquran-cloud/reciters/:edition/chapters/:chapter', async (req, reply) => {
    const { edition, chapter } = parse(
      z.object({ edition: z.enum(ALQURAN_CLOUD_EDITIONS), chapter: chapterId }).strict(),
      req.params,
    );
    return cachedExternal(reply, `recitation:${edition}:${chapter}`, async () => {
      const data = await alQuranCloudData(`/surah/${chapter}/${encodeURIComponent(edition)}`);
      const ayahs =
        typeof data === 'object' && data !== null && Array.isArray((data as { ayahs?: unknown }).ayahs)
          ? (data as { ayahs: unknown[] }).ayahs
          : [];
      const audioFiles = ayahs.flatMap((item) => {
        if (typeof item !== 'object' || item === null) return [];
        const ayah = item as Record<string, unknown>;
        const verseNumber = Number(ayah.numberInSurah);
        const urlValue = typeof ayah.audio === 'string' ? ayah.audio : '';
        let url: URL;
        try {
          url = new URL(urlValue);
        } catch {
          return [];
        }
        if (
          !Number.isInteger(verseNumber) ||
          verseNumber < 1 ||
          verseNumber > 286 ||
          url.protocol !== 'https:' ||
          url.hostname !== ALQURAN_CLOUD_AUDIO_HOST
        ) {
          return [];
        }
        return [{ verse_key: `${chapter}:${verseNumber}`, url: url.toString(), segments: [] }];
      });
      if (audioFiles.length === 0) throw new Error('No approved AlQuranCloud audio files');
      return { audio_files: audioFiles };
    });
  });

  app.get('/chapters', async (req, reply) => {
    const q = parse(z.object({ language }).strict(), req.query);
    return proxy(reply, '/chapters', { language: q.language });
  });

  app.get('/chapters/:id', async (req, reply) => {
    const { id } = parse(z.object({ id: chapterId }), req.params);
    const q = parse(z.object({ language }).strict(), req.query);
    return proxy(reply, `/chapters/${id}`, { language: q.language });
  });

  app.get('/chapters/:id/info', async (req, reply) => {
    const { id } = parse(z.object({ id: chapterId }), req.params);
    const q = parse(z.object({ language }).strict(), req.query);
    return proxy(reply, `/chapters/${id}/info`, { language: q.language });
  });

  app.get('/juzs', async (req, reply) => {
    parse(z.object({}).strict(), req.query);
    return proxy(reply, '/juzs');
  });

  app.get('/pages/:page/verses', async (req, reply) => {
    const { page } = parse(z.object({ page: pageNumber }), req.params);
    // A printed page is small, but the book pager still walks the pagination cursor.
    const q = parse(
      z.object({ language, translations: translationIds, mushaf, ...pagination }).strict(),
      req.query,
    );
    // Each printed Mushaf has its own page count: 548 pages for the 16-line IndoPak print.
    if (q.mushaf !== undefined && page > MUSHAF_PAGE_COUNTS[q.mushaf]) {
      throw app.httpErrors.badRequest(`page must be at most ${MUSHAF_PAGE_COUNTS[q.mushaf]} for mushaf ${q.mushaf}`);
    }
    return proxy(reply, `/verses/by_page/${page}`, {
      ...verseQuery(q),
      ...(q.mushaf !== undefined ? { mushaf: String(q.mushaf) } : {}),
      page: String(q.page),
      per_page: String(q.per_page),
    });
  });

  app.get('/chapters/:id/verses', async (req, reply) => {
    const { id } = parse(z.object({ id: chapterId }), req.params);
    const q = parse(
      z.object({ language, translations: translationIds, ...pagination }).strict(),
      req.query,
    );
    return proxy(reply, `/verses/by_chapter/${id}`, {
      ...verseQuery(q),
      page: String(q.page),
      per_page: String(q.per_page),
    });
  });

  app.get('/juzs/:juz/verses', async (req, reply) => {
    const { juz } = parse(z.object({ juz: juzNumber }), req.params);
    const q = parse(
      z.object({ language, translations: translationIds, ...pagination }).strict(),
      req.query,
    );
    return proxy(reply, `/verses/by_juz/${juz}`, {
      ...verseQuery(q),
      page: String(q.page),
      per_page: String(q.per_page),
    });
  });

  app.get('/verses/:key', async (req, reply) => {
    const { key } = parse(z.object({ key: verseKey }), req.params);
    const q = parse(z.object({ language, translations: translationIds }).strict(), req.query);
    return proxy(reply, `/verses/by_key/${key}`, verseQuery(q));
  });

  app.get('/translations', async (req, reply) => {
    const q = parse(z.object({ language }).strict(), req.query);
    return proxy(reply, '/resources/translations', { language: q.language });
  });

  app.get('/reciters', async (req, reply) => {
    const q = parse(z.object({ language }).strict(), req.query);
    return proxy(reply, '/resources/recitations', { language: q.language });
  });

  app.get('/chapter-reciters', async (req, reply) => {
    const q = parse(z.object({ language }).strict(), req.query);
    return proxy(reply, '/resources/chapter_reciters', { language: q.language });
  });

  app.get('/recitations/:id/chapters/:chapter', async (req, reply) => {
    const { id, chapter } = parse(z.object({ id: resourceId, chapter: chapterId }), req.params);
    const q = parse(z.object(pagination).strict(), req.query);
    return proxy(
      reply,
      `/verses/by_chapter/${chapter}`,
      {
        audio: String(id),
        words: 'false',
        fields: 'verse_key',
        page: String(q.page),
        per_page: String(q.per_page),
      },
      versesToAudioFiles,
    );
  });

  app.get('/chapter-reciters/:id/chapters/:chapter', async (req, reply) => {
    const { id, chapter } = parse(z.object({ id: resourceId, chapter: chapterId }), req.params);
    parse(z.object({}).strict(), req.query);
    return proxy(reply, `/chapter_recitations/${id}/${chapter}`, { segments: 'true' });
  });

  app.get('/recitations/:id/ayahs/:key', async (req, reply) => {
    const { id, key } = parse(z.object({ id: resourceId, key: verseKey }), req.params);
    parse(z.object({}).strict(), req.query);
    return proxy(reply, `/recitations/${id}/by_ayah/${key}`);
  });

  // Tafsir at three depths in each supported language; only the selected resource is fetched.
  app.get('/tafsir/:level/:key', async (req, reply) => {
    const { level, key } = parse(z.object({ level: z.enum(TAFSIR_LEVELS), key: verseKey }), req.params);
    const { lang } = parse(
      z.object({ lang: z.enum(TAFSIR_LANGUAGES).default('en') }).strict(),
      req.query,
    );
    const id = TAFSIR_RESOURCES[lang][level];
    return proxy(
      reply,
      `/tafsirs/${id}/by_ayah/${key}`,
      {},
      (body) => toTafsir(body, level, key, lang),
      `lang=${lang}`,
    );
  });
}
