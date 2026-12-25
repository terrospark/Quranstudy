import type { FastifyInstance, FastifyReply } from 'fastify';
import { existsSync, readFileSync } from 'node:fs';
import { z } from 'zod';
import type { ContentCache } from '../cache/contentCache.js';
import { UpstreamError, type QfContentClient } from '../qf/contentClient.js';
import { resolveAudioUrls } from './audioUrls.js';
import type { ContentCopy } from './local/contentCopy.js';
import { canServe, IncompleteCopy, type LocalContent } from './local/localContent.js';
import { versesToAudioFiles } from './recitationTimings.js';
import { toTafsir, TAFSIR_LANGUAGES, TAFSIR_LEVELS, TAFSIR_RESOURCES } from './tafsir.js';

export interface ContentRouteDeps {
  client: QfContentClient;
  cache: ContentCache;
  /** Public audio-source APIs use fixed hosts; injected separately for tests. */
  externalFetch?: typeof fetch;
  /** The server's own synced copy. Without one, or when it is too old, everything is read live. */
  copy?: ContentCopy | null;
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
// No leading zeros and no repeats: "020" and "20,20" would each be another cache key for the
// same upstream response.
const translationIds = z
  .string()
  .regex(/^[1-9]\d{0,5}(,[1-9]\d{0,5}){0,2}$/, 'translations must be up to 3 comma-separated ids')
  .refine((s) => new Set(s.split(',')).size === s.split(',').length, 'translations must not repeat')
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
const MP3QURAN_BASE = 'https://www.mp3quran.net/api/v3';

/**
 * Whole-surah recordings the Quran Foundation API does not carry, by the Quran.com chapter-reciter
 * id the app knows them by. 155: Noreen Siddiq, ad-Duri 'an Abi 'Amr.
 */
const LOCAL_CHAPTER_AUDIO: ReadonlyMap<number, string> = new Map([
  [155, 'https://download.quranicaudio.com/quran/noreen_siddiq/'],
]);

/**
 * Where each ayah starts and ends in those recordings, in ms: chapter -> [from, to] per ayah, by the
 * Hafs ayah numbers the app's text uses. Measured by locating per-ayah cuts of the same recording
 * (github.com/quranstatic/noreen-siddiq-2) inside the whole-surah files; only the numbers are kept.
 */
type ChapterTimings = Readonly<Record<string, readonly (readonly [number, number])[]>>;
const chapterTimingsSchema = z.record(
  z.string(),
  z.array(z.tuple([z.number().int().min(0), z.number().int().min(1)])),
);

/** Reads server/content/chapter-timings/<id>.json; a recording without the file plays untimed. */
function loadChapterTimings(id: number): ChapterTimings {
  const path = new URL(`../../content/chapter-timings/${id}.json`, import.meta.url);
  if (!existsSync(path)) return {};
  return chapterTimingsSchema.parse(JSON.parse(readFileSync(path, 'utf8')));
}
const LOCAL_CHAPTER_TIMINGS: ReadonlyMap<number, ChapterTimings> = new Map(
  [...LOCAL_CHAPTER_AUDIO.keys()].map((id) => [id, loadChapterTimings(id)]),
);
const MP3QURAN_AUDIO_HOST = 'cdn.mp3quran.net';
/** Hafs from Asim, murattal and mujawwad: the reading the app's text and ayah numbers follow. */
const MP3QURAN_HAFS: ReadonlySet<string> = new Set(['حفص عن عاصم', 'المصحف المجود']);

/**
 * Word timings for mp3quran.net recordings, from the open quran-word-align dataset by Voltaro Studio
 * (CC-BY 4.0), pinned to one revision so the data cannot change under the app. Keyed by mp3quran
 * read id; the value is the dataset's folder for that recording. Its words are numbered like
 * Quran.com's, and a repeated phrase repeats its numbers, as Quran.com's segments do.
 */
const WORD_TIMINGS_BASE =
  'https://huggingface.co/datasets/voltarostudio/quran-word-timings-mp3quran/resolve/b86d2237f78c6b1b798f56c46e18041a37270ec0/timings';
const MP3QURAN_WORD_TIMINGS: ReadonlyMap<number, string> = new Map([
  [81, 'fares-abbad'],
  [86, 'qatami'],
  [12, 'abkar'],
  [20, 'jaleel'],
  [62, 'juhani'],
  [46, 'bukhatir'],
  [288, 'mustafa-ismail-mujawwad'],
  [59, 'abdullah-matrood'],
  [67, 'abdulmohsen-qasim'],
  [43, 'salah-budair'],
  [122, 'mahmoud-banna-mujawwad'],
  [60, 'basfar'],
  [109, 'ayyub'],
  [74, 'ali-hudhaifi'],
  [76, 'ali-jaber'],
  [92, 'yasser-dosari'],
  [24, 'khalifa-tunaiji'],
  [5, 'ajmi'],
  [54, 'sudais'],
  [51, 'abdulbasit-abdulsamad-mujawwad'],
  [245, 'mansour-salimi'],
]);

type WordSegment = [number, number, number];

type AyahTimestamp = {
  verse_key: string;
  timestamp_from: number;
  timestamp_to: number;
  segments: WordSegment[];
};

/** Indexes of the longest strictly increasing run of `values`, the earliest such run on a tie. */
function longestIncreasing(values: readonly number[]): Set<number> {
  const length = values.map(() => 1);
  const before = values.map(() => -1);
  let best = values.length > 0 ? 0 : -1;
  for (let i = 0; i < values.length; i += 1) {
    for (let j = 0; j < i; j += 1) {
      if (values[j]! < values[i]! && length[j]! + 1 > length[i]!) {
        length[i] = length[j]! + 1;
        before[i] = j;
      }
    }
    if (length[i]! > length[best]!) best = i;
  }
  const out = new Set<number>();
  for (let i = best; i >= 0; i = before[i]!) out.add(i);
  return out;
}

/** A first word is taken to be stretched over the opening when it starts this long before the listed ayah. */
const OPENING_SLACK_MS = 1000;

/**
 * Where a surah's first ayah starts. The word timings often stretch its first word back over the
 * basmala recited before it, so the ayah would light up while the basmala is still being read. When
 * the listed start falls inside that first word, the ayah starts there instead.
 */
function afterOpening(segments: readonly WordSegment[], listedFrom: number | undefined): number {
  const first = segments.reduce((a, b) => (b[1] < a[1] ? b : a));
  if (
    listedFrom === undefined ||
    listedFrom <= first[1] + OPENING_SLACK_MS ||
    listedFrom >= first[2]
  )
    return first[1];
  return listedFrom;
}

/**
 * Joins a surah's ayah timings with its word timings. The two come from different measurements of
 * the same recording and do not always agree, and where they disagree it is the ayah timings that
 * are off: they can end an ayah before its last word does, squeeze a surah's opening ayat into a
 * few seconds, leave the last ayah out, or run past the end of the recording. So each ayah that
 * has words is bounded by them, and an ayah without words keeps its listed timing. Only when an
 * ayah is in neither do the ayah timings stand as they are, each keeping the words that sit inside
 * it, because a word outside it would light up while another ayah is recited.
 */
function withWordTimings(
  chapter: number,
  ayat: readonly AyahTimestamp[],
  words: ReadonlyMap<number, WordSegment[]>,
): AyahTimestamp[] {
  // mp3quran.net leaves the last ayah out of some surahs and the words leave an ayah out of others,
  // so the surah runs to whichever goes further, and every ayah must be in at least one of the two.
  const listed = new Map(ayat.map((t) => [Number(t.verse_key.split(':')[1]), t]));
  const last = Math.max(0, ...listed.keys(), ...words.keys());
  const spans: ({ from: number; to: number; segments: WordSegment[] } | undefined)[] = [];
  for (let ayah = 1; ayah <= last; ayah += 1) {
    const segments = words.get(ayah);
    spans.push(
      segments && {
        from: Math.min(...segments.map((w) => w[1])),
        to: Math.max(...segments.map((w) => w[2])),
        segments,
      },
    );
  }
  const covered =
    words.size > 0 && spans.every((span, i) => span !== undefined || listed.has(i + 1));
  if (covered) {
    // A few surahs have an ayah placed out of order (the reciter went back, or the alignment slipped).
    // The longest run of ayat whose starts keep increasing is trusted; an ayah outside it loses its
    // words and takes whatever room is left between its neighbours.
    const timed = spans.flatMap((span, i) => (span ? [i] : []));
    const run = longestIncreasing(timed.map((i) => spans[i]!.from));
    const trusted = new Set(timed.filter((_, at) => run.has(at)));
    let previousEnd = 0;
    return spans.map((span, i) => {
      // Where the following ayah starts: by its words, or by the list when it has none.
      let next: number | undefined;
      for (let j = i + 1; j < spans.length && next === undefined; j += 1) {
        if (trusted.has(j)) next = spans[j]!.from;
        else if (!spans[j]) next = listed.get(j + 1)?.timestamp_from;
      }
      const verse_key = `${chapter}:${i + 1}`;
      if (span && trusted.has(i)) {
        // An ayah ends with its last word, or where the next begins if that comes first. The last ayah
        // ends with its last word too: mp3quran.net's own end can lie past the end of the recording.
        const from =
          i === 0
            ? afterOpening(span.segments, listed.get(1)?.timestamp_from)
            : Math.max(span.from, previousEnd);
        const to = Math.max(from + 1, Math.min(span.to, next ?? span.to));
        const segments = span.segments
          .filter((w) => w[1] < to && w[2] > from)
          .map((w): WordSegment => [w[0], Math.max(w[1], from), Math.min(w[2], to)]);
        previousEnd = to;
        return { verse_key, timestamp_from: from, timestamp_to: to, segments };
      }
      // No usable words: the listed ayah timing, kept between its neighbours.
      const own = span ? undefined : listed.get(i + 1);
      const from = Math.max(
        previousEnd,
        Math.min(own?.timestamp_from ?? previousEnd, (next ?? Infinity) - 1),
      );
      const to = Math.max(
        from + 1,
        Math.min(own?.timestamp_to ?? Infinity, next ?? own?.timestamp_to ?? span?.to ?? from + 1),
      );
      previousEnd = to;
      return { verse_key, timestamp_from: from, timestamp_to: to, segments: [] };
    });
  }
  return ayat.map((t) => {
    const segments = words.get(Number(t.verse_key.split(':')[1]));
    const fits = segments?.every(
      ([, from, to]) => from >= t.timestamp_from - 500 && to <= t.timestamp_to + 500,
    );
    return segments && fits ? { ...t, segments } : t;
  });
}

/** One surah's word timings from the dataset, per ayah number; anything malformed is dropped. */
function parseWordTimings(body: unknown): Map<number, WordSegment[]> {
  const out = new Map<number, WordSegment[]>();
  if (!body || typeof body !== 'object' || Array.isArray(body)) return out;
  for (const [key, rows] of Object.entries(body as Record<string, unknown>)) {
    const ayah = Number(key);
    if (!Number.isInteger(ayah) || ayah < 1 || ayah > 286 || !Array.isArray(rows)) continue;
    const segments: WordSegment[] = [];
    for (const row of rows) {
      if (!Array.isArray(row)) continue;
      const [word, from, to] = row.map(Number);
      if (!Number.isInteger(word) || word! < 1 || word! > 200) continue;
      if (!Number.isFinite(from) || !Number.isFinite(to) || from! < 0 || to! <= from!) continue;
      segments.push([word!, Math.round(from!), Math.round(to!)]);
    }
    if (segments.length > 0) out.set(ayah, segments);
  }
  return out;
}
interface Mp3QuranRead {
  id: number;
  name: string;
  arabicName: string;
  style: string;
  folder: string;
}
const alQuranCloudEditionSet: ReadonlySet<string> = new Set(ALQURAN_CLOUD_EDITIONS);

/** Fields Jariya needs for verse and word-by-word views. Fixed server-side. */
const VERSE_QUERY = {
  words: 'true',
  fields: 'text_uthmani,chapter_id',
  word_fields:
    'text_uthmani,text_uthmani_tajweed,text_imlaei,text_indopak,code_v2,v2_page,verse_key,location,line_number,page_number',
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
        // Returned, not sent: `fromCopy` may still put an older copy in its place.
        void reply.status(status);
        return {
          error: {
            code: status === 404 ? 'not_found' : 'upstream_error',
            message: status === 404 ? 'Not found' : 'Quran content is temporarily unavailable',
          },
        };
      }
      throw err;
    }
  }

  /**
   * Answers from the server's own copy while that is at most a day old, and says so with `synced`:
   * only such text may be kept as an offline copy on a phone. Otherwise the request is read live,
   * and an older copy that is still allowed stands in, unmarked, when that fails.
   */
  async function fromCopy(
    reply: FastifyReply,
    name: string,
    q: { language: string; translations?: string | undefined },
    build: (content: LocalContent, translations: number[]) => Promise<object>,
    live: () => Promise<unknown>,
  ) {
    const { copy } = deps;
    const translations = q.translations?.split(',').map(Number) ?? [];
    if (!copy?.usable || !canServe(q.language, translations)) return live();
    const recentForMs = copy.recentForMs;
    if (recentForMs === 0) {
      const answer = await live();
      if (reply.statusCode < 500) return answer;
      try {
        const old = await build(copy.content, translations);
        void reply.status(200).header('cache-control', 'no-store');
        return old;
      } catch (err) {
        if (err instanceof IncompleteCopy) return answer;
        throw err;
      }
    }
    try {
      const key = `copy:${copy.version}|${name}|${translations.join(',')}`;
      const { value, remainingSeconds } = await cache.getOrLoad(key, async () => ({
        ...(await build(copy.content, translations)),
        synced: true,
      }));
      const maxAge = Math.min(remainingSeconds, Math.floor(recentForMs / 1000));
      void reply.header('cache-control', `public, max-age=${maxAge}`);
      return value;
    } catch (err) {
      if (err instanceof IncompleteCopy) return live();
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
    if (payload.code !== 200 || payload.data == null)
      throw new Error('Invalid AlQuranCloud response');
    return payload.data;
  }

  async function cachedExternal(reply: FastifyReply, key: string, loader: () => Promise<unknown>) {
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
        typeof data === 'object' &&
        data !== null &&
        Array.isArray((data as { ayahs?: unknown }).ayahs)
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

  /** mp3quran.net's API answers automated clients with an HTML page unless they look like a browser. */
  async function mp3QuranJson(path: string): Promise<unknown> {
    const response = await externalFetch(`${MP3QURAN_BASE}${path}`, {
      headers: { accept: 'application/json', 'user-agent': 'Mozilla/5.0 (compatible; Jariya)' },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`mp3quran returned ${response.status}`);
    return response.json();
  }

  /**
   * The mp3quran.net recordings that follow the screen ayah by ayah: complete, timed, and in the
   * Hafs reading the text uses (other riwayat number the ayat differently). Keyed by read id.
   */
  async function mp3QuranReads(): Promise<Map<number, Mp3QuranRead>> {
    const result = await cache.getOrLoad('mp3quran:reads', async () => {
      const [timed, catalog] = await Promise.all([
        mp3QuranJson('/ayat_timing/reads'),
        mp3QuranJson('/reciters?language=eng'),
      ]);
      const moshafs = new Map<number, { name: string; style: string }>();
      const reciters = (catalog as { reciters?: unknown })?.reciters;
      for (const r of Array.isArray(reciters) ? reciters : []) {
        const reciter = r as { name?: unknown; moshaf?: unknown };
        for (const m of Array.isArray(reciter.moshaf) ? reciter.moshaf : []) {
          const moshaf = m as { id?: unknown; name?: unknown };
          if (typeof moshaf.id !== 'number' || typeof reciter.name !== 'string') continue;
          const style =
            typeof moshaf.name === 'string' ? (moshaf.name.split(' - ')[1] ?? '').trim() : '';
          moshafs.set(moshaf.id, { name: reciter.name.trim(), style });
        }
      }
      const reads: Mp3QuranRead[] = [];
      for (const t of Array.isArray(timed) ? timed : []) {
        const read = t as {
          id?: unknown;
          name?: unknown;
          rewaya?: unknown;
          folder_url?: unknown;
          soar_count?: unknown;
        };
        if (typeof read.id !== 'number' || typeof read.folder_url !== 'string') continue;
        if (typeof read.rewaya !== 'string' || !MP3QURAN_HAFS.has(read.rewaya.trim())) continue;
        if (read.soar_count !== 114) continue;
        let folder: URL;
        try {
          folder = new URL(read.folder_url);
        } catch {
          continue;
        }
        if (
          folder.protocol !== 'https:' ||
          folder.hostname !== MP3QURAN_AUDIO_HOST ||
          !folder.pathname.endsWith('/')
        )
          continue;
        const known = moshafs.get(read.id);
        const arabicName = typeof read.name === 'string' ? read.name.trim() : '';
        const mujawwad = read.rewaya.trim() === 'المصحف المجود';
        reads.push({
          id: read.id,
          name: known?.name || arabicName || `Reciter ${read.id}`,
          arabicName,
          style: known?.style || (mujawwad ? 'Mujawwad' : 'Murattal'),
          folder: folder.toString(),
        });
      }
      if (reads.length === 0) throw new Error('No timed mp3quran recitations');
      reads.sort((a, b) => a.name.localeCompare(b.name));
      return reads;
    });
    return new Map(result.value.map((r) => [r.id, r]));
  }

  /** A recording's word timings for one surah, or none when it has none or the dataset is unreachable. */
  async function mp3QuranWordTimings(
    id: number,
    chapter: number,
  ): Promise<Map<number, WordSegment[]>> {
    const folder = MP3QURAN_WORD_TIMINGS.get(id);
    if (!folder) return new Map();
    try {
      const result = await cache.getOrLoad(`mp3quran:words:${id}:${chapter}`, async () => {
        const response = await externalFetch(
          `${WORD_TIMINGS_BASE}/${folder}/${String(chapter).padStart(3, '0')}.json`,
          {
            headers: { accept: 'application/json' },
            signal: AbortSignal.timeout(10_000),
          },
        );
        if (!response.ok) throw new Error(`word timings returned ${response.status}`);
        const parsed = parseWordTimings(await response.json());
        if (parsed.size === 0) throw new Error('No word timings');
        return [...parsed.entries()];
      });
      return new Map(result.value);
    } catch {
      return new Map();
    }
  }

  async function cachedMp3Quran(reply: FastifyReply, load: () => Promise<unknown>) {
    try {
      const value = await load();
      void reply.header('cache-control', 'public, max-age=86400');
      return value;
    } catch (error) {
      // A missing reciter is the caller's mistake, not the upstream's; let Fastify answer 404.
      if ((error as { statusCode?: number }).statusCode === 404) throw error;
      return reply.status(502).send({
        error: {
          code: 'upstream_error',
          message: 'Additional recitations are temporarily unavailable',
        },
      });
    }
  }

  app.get('/mp3quran/reciters', async (_req, reply) =>
    cachedMp3Quran(reply, async () => ({
      reciters: [...(await mp3QuranReads()).values()].map(({ id, name, arabicName, style }) => ({
        id,
        name,
        arabic_name: arabicName,
        style,
      })),
    })),
  );

  // Shaped like Quran.com's chapter audio, so the app reads both the same way.
  app.get('/mp3quran/reciters/:id/chapters/:chapter', async (req, reply) => {
    const { id, chapter } = parse(
      z.object({ id: z.coerce.number().int().min(1).max(100_000), chapter: chapterId }).strict(),
      req.params,
    );
    return cachedMp3Quran(reply, async () => {
      const read = (await mp3QuranReads()).get(id);
      if (!read) throw app.httpErrors.notFound('Unknown reciter');
      const timing = await cache.getOrLoad(`mp3quran:timing:${id}:${chapter}`, async () => {
        const rows = await mp3QuranJson(`/ayat_timing?surah=${chapter}&read=${id}`);
        const timestamps = (Array.isArray(rows) ? rows : []).flatMap((row) => {
          const r = row as { ayah?: unknown; start_time?: unknown; end_time?: unknown };
          const ayah = Number(r.ayah);
          const from = Number(r.start_time);
          const to = Number(r.end_time);
          if (!Number.isInteger(ayah) || ayah < 1 || ayah > 286) return [];
          if (!Number.isFinite(from) || !Number.isFinite(to) || from < 0 || to <= from) return [];
          return [
            {
              verse_key: `${chapter}:${ayah}`,
              timestamp_from: Math.round(from),
              timestamp_to: Math.round(to),
              segments: [],
            },
          ];
        });
        if (timestamps.length === 0) throw new Error('No mp3quran timings');
        return timestamps;
      });
      // Word timings are an extra: without them the surah still plays and follows ayah by ayah.
      const words = await mp3QuranWordTimings(id, chapter);
      return {
        audio_file: {
          audio_url: new URL(`${String(chapter).padStart(3, '0')}.mp3`, read.folder).toString(),
          timestamps: withWordTimings(chapter, timing.value, words),
        },
      };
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
      throw app.httpErrors.badRequest(
        `page must be at most ${MUSHAF_PAGE_COUNTS[q.mushaf]} for mushaf ${q.mushaf}`,
      );
    }
    const print = q.mushaf ?? 1;
    return fromCopy(
      reply,
      `page ${page} of ${print}, ${q.page}/${q.per_page}`,
      q,
      (content, translations) =>
        content.byPage(page, { translations, mushaf: print, page: q.page, perPage: q.per_page }),
      () =>
        proxy(reply, `/verses/by_page/${page}`, {
          ...verseQuery(q),
          ...(q.mushaf !== undefined ? { mushaf: String(q.mushaf) } : {}),
          page: String(q.page),
          per_page: String(q.per_page),
        }),
    );
  });

  app.get('/chapters/:id/verses', async (req, reply) => {
    const { id } = parse(z.object({ id: chapterId }), req.params);
    const q = parse(
      z.object({ language, translations: translationIds, ...pagination }).strict(),
      req.query,
    );
    return fromCopy(
      reply,
      `chapter ${id}, ${q.page}/${q.per_page}`,
      q,
      (content, translations) =>
        content.byChapter(id, { translations, mushaf: 1, page: q.page, perPage: q.per_page }),
      () =>
        proxy(reply, `/verses/by_chapter/${id}`, {
          ...verseQuery(q),
          page: String(q.page),
          per_page: String(q.per_page),
        }),
    );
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
    return fromCopy(
      reply,
      `verse ${key}`,
      q,
      (content, translations) => content.byKey(key, { translations, mushaf: 1 }),
      () => proxy(reply, `/verses/by_key/${key}`, verseQuery(q)),
    );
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
    const local = LOCAL_CHAPTER_AUDIO.get(Number(id));
    if (local) {
      // Same shape as Quran.com's chapter audio; ayah timings when we have them, none otherwise.
      const timestamps = (LOCAL_CHAPTER_TIMINGS.get(Number(id))?.[String(chapter)] ?? []).map(
        ([from, to], i) => ({
          verse_key: `${chapter}:${i + 1}`,
          timestamp_from: from,
          timestamp_to: to,
          segments: [],
        }),
      );
      void reply.header('cache-control', 'public, max-age=86400');
      return {
        audio_file: {
          chapter_id: Number(chapter),
          audio_url: `${local}${String(chapter).padStart(3, '0')}.mp3`,
          timestamps,
        },
      };
    }
    return proxy(reply, `/chapter_recitations/${id}/${chapter}`, { segments: 'true' });
  });

  app.get('/recitations/:id/ayahs/:key', async (req, reply) => {
    const { id, key } = parse(z.object({ id: resourceId, key: verseKey }), req.params);
    parse(z.object({}).strict(), req.query);
    return proxy(reply, `/recitations/${id}/by_ayah/${key}`);
  });

  // Tafsir at three depths in each supported language; only the selected resource is fetched.
  app.get('/tafsir/:level/:key', async (req, reply) => {
    const { level, key } = parse(
      z.object({ level: z.enum(TAFSIR_LEVELS), key: verseKey }),
      req.params,
    );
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
