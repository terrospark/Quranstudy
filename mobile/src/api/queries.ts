import { useEffect } from 'react';
import { skipToken, useMutation, useQueries, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { HIDDEN_QF_AYAH, POPULAR_ALQURAN_CLOUD, POPULAR_MP3QURAN, POPULAR_QF_CHAPTER, UNLISTED_QF_CHAPTER } from '../features/reader/popularReciters';
import { router } from '../navigation/router';
import { haptics } from '../haptics';
import { useAuth } from '../state/auth';
import { useCelebration, useLearner } from '../state/learner';
import { createRequestId, writeOrQueue } from '../sync/queue';
import { ApiError, api } from './client';
import { queryClient } from './queryClient';
import { RECITERS_QUERY_KEY } from './recitersKey';
import { dateAfter, rangeOf, reflectionOn, type ReflectionRange } from './reflectionOfDay';
import {
  parseChapter,
  parseHifzSummary,
  parseJuz,
  parseMe,
  parseReciter,
  parseChapterReciter,
  parseAlQuranCloudReciter,
  parseMp3QuranReciter,
  parseReflection,
  pickDefaultLearner,
  parseVerse,
  parseVersePage,
  parseDailyPortion,
} from './parse';
import type { PortionWay, AyahAudio, Chapter, HifzSummary, Juz, Me, QuranSearchResponse, Reciter, ReciterId, ReciterKind, ReciterSource, Reflection, Verse, DailyPortionState } from './types';

import { dateInTimeZone, localDate } from './dates';
import { recitationQuery } from './recitationQuery';
import quranMeta from './quranMeta.json';
import { fetchPageVerses } from './pageVerses';
import { readPage, readPageInAnyTranslation, writePage } from '../quran/pageFiles';
import { savedChapter } from '../quran/savedChapter';
import { MADANI_EDITION, type MushafEdition } from '../features/reader/mushafEditions';
import { useReaderSettings } from '../features/reader/readerSettings';
import { unlockForToday } from '../features/quranLock/sync';
import { clearSelfLockDone, markSelfLockDone } from '../features/quranLock/self/bridge';
import { clearChildLockDone, markChildLockDone } from '../features/quranLock/child/bridge';
import { applyTicks } from '../features/portion/ways';

type Json = Record<string, unknown>;
const list = (body: unknown, key: string): unknown[] => {
  const v = (body as Json | null | undefined)?.[key];
  return Array.isArray(v) ? v : [];
};

export { localDate };

/**
 * The learner's "today" as the server's Quran Lock sees it: the date in the
 * daily-portion settings time zone cached for this learner, else the device date.
 */
export function doneDate(qc: QueryClient, learnerId: string | null, now: Date = new Date()): string {
  const tz = qc.getQueryData<DailyPortionState>(['daily-portion', learnerId])?.settings?.timezone;
  return dateInTimeZone(tz, now);
}

/**
 * How long learner data counts as fresh. Mutations invalidate what they change,
 * so this only stops refetches on every mount and tab switch.
 */
export const LIVE_STALE_MS = 60_000;

export const useMe = () =>
  useQuery<Me>({
    queryKey: ['me'],
    // Guests have no profile to load; 'unknown' still fetches so tests and cold starts behave as before.
    enabled: useAuth((s) => s.state !== 'out'),
    staleTime: LIVE_STALE_MS,
    queryFn: async () => parseMe(await api(ME_PATH)),
  });

export const parseChapters = (body: unknown): Chapter[] => list(body, 'chapters').map(parseChapter);

export function parseJuzs(body: unknown): Juz[] {
  // The API may list a juz more than once; keep the first of each number.
  const seen = new Set<number>();
  return list(body, 'juzs')
    .map(parseJuz)
    .filter((j) => !seen.has(j.number) && !!seen.add(j.number));
}

/**
 * The surah and juz lists ship inside the app (src/api/quranMeta.json, from
 * scripts/gen-quran-meta.mjs), so the Read tab never waits on the network. The shipped copy counts
 * as old: the server's copy replaces it in the background, and then stays fresh for a week.
 */
const QURAN_META_STALE_MS = 7 * 24 * 60 * 60 * 1000;

export const useChapters = () =>
  useQuery<Chapter[]>({
    queryKey: ['chapters'],
    staleTime: QURAN_META_STALE_MS,
    initialData: () => parseChapters(quranMeta),
    initialDataUpdatedAt: 0,
    queryFn: async () => parseChapters(await api('/v1/content/chapters?language=en')),
  });

export const useJuzs = () =>
  useQuery<Juz[]>({
    queryKey: ['juzs'],
    staleTime: QURAN_META_STALE_MS,
    initialData: () => parseJuzs(quranMeta),
    initialDataUpdatedAt: 0,
    queryFn: async () => parseJuzs(await api('/v1/content/juzs')),
  });

export const useVerses = (chapter: number, translationId = 20) =>
  useQuery<Verse[]>({
    queryKey: ['verses', chapter, translationId],
    staleTime: Infinity,
    // A malformed key gives chapter 0; never ask the API for it.
    enabled: chapter > 0,
    queryFn: async ({ signal, client }) => {
      const onStart = (start: Verse[]) => {
        client.setQueryData(chapterStartKey(chapter, translationId), start);
      };
      // From the phone when the whole surah is there; only then is the network not needed.
      return (await savedChapter(chapter, translationId, signal, onStart))
        ?? fetchChapterVerses(chapter, translationId, signal, onStart);
    },
  });

const chapterStartKey = (chapter: number, translationId: number) => ['verses-start', chapter, translationId] as const;

/**
 * A long surah's first page of ayat, there as soon as it arrives, while `useVerses` fetches the
 * rest. Kept under its own key: `useVerses` is always the whole surah, which practice, tests and
 * playback count on. It fetches nothing itself.
 */
export const useChapterStart = (chapter: number, translationId = 20): Verse[] | undefined =>
  useQuery<Verse[]>({ queryKey: chapterStartKey(chapter, translationId), queryFn: skipToken, staleTime: Infinity }).data;

/** The longest surah is 286 ayat, six pages of 50. A count above this is not trusted. */
const MAX_CHAPTER_PAGES = 8;

/**
 * Every ayah of a chapter, in order. The first page says how many pages there are, and the rest
 * are asked for together: Al-Baqarah is two waits where it was six, one after another. If any
 * page fails the whole read fails, so a surah is never shown with a gap. `onStart` is given the
 * first page as soon as it is in, when more are to follow.
 */
export async function fetchChapterVerses(
  chapter: number,
  translationId: number,
  signal: AbortSignal,
  onStart?: (start: Verse[]) => void,
): Promise<Verse[]> {
  const fetchPage = async (page: number) =>
    parseVersePage(
      await api(
        `/v1/content/chapters/${chapter}/verses?language=en&translations=${translationId}&page=${page}&per_page=50`,
        { signal },
      ),
    );
  const first = await fetchPage(1);
  const verses = [...first.verses];
  const total = first.pagination.totalPages;
  if (total > 1 || first.pagination.nextPage !== null) onStart?.(first.verses);
  if (total > 1 && total <= MAX_CHAPTER_PAGES) {
    const rest = await Promise.all(Array.from({ length: total - 1 }, (_, i) => fetchPage(i + 2)));
    for (const res of rest) verses.push(...res.verses);
    return verses;
  }
  // No usable page count: follow next_page one page at a time.
  let page = 1;
  let next = first.pagination.nextPage;
  while (next !== null && next > page) {
    page = next;
    const res = await fetchPage(page);
    verses.push(...res.verses);
    next = res.pagination.nextPage;
  }
  return verses;
}

/** The chapter endpoint's page size: page n holds ayat (n-1)*50+1 to n*50. */
export const VERSES_PER_PAGE = 50;

/** The pages of a chapter's verse list that hold ayat from..to. */
export function versePagesFor(from: number, to: number): number[] {
  const first = Math.ceil(from / VERSES_PER_PAGE);
  const last = Math.ceil(to / VERSES_PER_PAGE);
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

/**
 * Ayat from..to of one surah, for a short passage: only the page or two that hold them, asked for
 * together, instead of the whole surah one page after another. Small enough to keep on the phone.
 */
export const verseRangeQuery = (chapter: number, from: number, to: number, translationId = 20) => ({
  queryKey: ['verse-range', chapter, from, to, translationId] as const,
  staleTime: Infinity,
  enabled: chapter > 0 && from > 0 && to >= from,
  queryFn: async ({ signal }: { signal: AbortSignal }): Promise<Verse[]> => {
    const pages = await Promise.all(
      versePagesFor(from, to).map(async (page) =>
        parseVersePage(
          await api(
            `/v1/content/chapters/${chapter}/verses?language=en&translations=${translationId}&page=${page}&per_page=${VERSES_PER_PAGE}`,
            { signal },
          ),
        ),
      ),
    );
    return pages.flatMap((p) => p.verses).filter((v) => v.verseNumber >= from && v.verseNumber <= to);
  },
});

export const useVerseRange = (chapter: number, from: number, to: number, translationId = 20) =>
  useQuery<Verse[]>(verseRangeQuery(chapter, from, to, translationId));

/** One ayah by its key, with its meaning. Shared by `useVerseByKey` and anything that asks for several at once. */
export const verseByKeyQuery = (key: string, translationId = 20) => ({
  queryKey: ['verse-by-key', key, translationId] as const,
  enabled: /^\d{1,3}:\d{1,3}$/.test(key) && translationId > 0,
  staleTime: Infinity,
  queryFn: async ({ signal }: { signal: AbortSignal }): Promise<Verse> => {
    const response = await api<{ verse: unknown }>(
      `/v1/content/verses/${key}?language=en&translations=${translationId}`,
      { signal },
    );
    return parseVerse(response.verse);
  },
});

export const useVerseByKey = (key: string, translationId = 20) => useQuery<Verse>(verseByKeyQuery(key, translationId));

export const useQuranSearch = (query: string, translationId = 20, page = 1) => {
  const normalized = query.trim();
  return useQuery<QuranSearchResponse>({
    queryKey: ['quran-search', normalized, translationId, page],
    enabled: normalized.length > 0 && normalized.length <= 200,
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({
        q: normalized,
        translation_id: String(translationId),
        page: String(page),
      });
      return api(`/v1/search?${params.toString()}`, { signal });
    },
  });
};

/**
 * Page-local data for the book pager; page responses may cross surah boundaries. `edition` picks the
 * printed Mushaf: the Madani print (the API default) or the 16-line IndoPak print, whose page and
 * line numbers are its own. Its pages are cached under their own key and file.
 *
 * Without a translation it takes the Learner's own, the one saved on the phone: any other would
 * need the network for a page that is already here.
 */
export const versesByPageQuery = (pageNumber: number, translationId = useReaderSettings.getState().translationId, edition: MushafEdition = MADANI_EDITION) => ({
    queryKey: edition.apiMushaf === null
      ? ['verses-by-page', pageNumber, translationId]
      : ['verses-by-page', pageNumber, translationId, edition.id],
    enabled: pageNumber >= 1 && pageNumber <= edition.pageCount,
    staleTime: Infinity,
    gcTime: 1000 * 60 * 30,
    queryFn: async ({ signal }: { signal: AbortSignal }) => {
      // A page saved on the phone opens straight away: the Quran text does not change, so there is
      // no reason to wait on the network for it.
      const saved = await readPage<Verse>(pageNumber, translationId, edition.apiMushaf);
      if (saved) return saved;
      const verses = await fetchPageVerses(pageNumber, translationId, edition, signal);
      void writePage(pageNumber, translationId, verses, edition.apiMushaf);
      return verses;
    },
  });

/**
 * `arabicOnly` is for a screen that draws the page's Arabic and never its translation: when the page
 * cannot be fetched (the translation was changed while offline), it opens the copy saved with another
 * one. That copy has its own key, so no screen can take its translation for the Learner's.
 */
export function useVersesByPage(
  pageNumber: number,
  translationId?: number,
  edition: MushafEdition = MADANI_EDITION,
  { arabicOnly = false }: { arabicOnly?: boolean } = {},
) {
  const own = useReaderSettings((s) => s.translationId);
  const page = useQuery<Verse[]>(versesByPageQuery(pageNumber, translationId ?? own, edition));
  const stuck = arabicOnly && page.data === undefined && (page.failureCount > 0 || page.fetchStatus === 'paused');
  const other = useQuery<Verse[] | null>({
    queryKey: ['saved-page-arabic', pageNumber, edition.id],
    enabled: stuck,
    gcTime: 0,
    retry: false,
    networkMode: 'always',
    queryFn: () => readPageInAnyTranslation<Verse>(pageNumber, edition.apiMushaf),
  });
  return stuck && other.data
    ? { ...page, data: other.data, isLoading: false, isError: false }
    : page;
}

export function prefetchAdjacentPages(centerPage: number, translationId?: number, edition: MushafEdition = MADANI_EDITION): void {
  const pages = [centerPage + 1, centerPage - 1, centerPage + 2];
  for (const page of pages) {
    if (page >= 1 && page <= edition.pageCount) {
      void queryClient.prefetchQuery(versesByPageQuery(page, translationId, edition)).catch(() => undefined);
    }
  }
}

export const useReciters = () =>
  useQuery<Reciter[]>({
    // Refresh the combined catalog daily.
    queryKey: RECITERS_QUERY_KEY,
    staleTime: 24 * 60 * 60 * 1000,
    queryFn: async () => {
      // All four catalogs are asked for together; each is still read in turn below, with the
      // same rule as before: the first must answer, the others may fail on their own.
      const optional = (path: string): Promise<unknown> => {
        const request = api(path);
        // Awaited later; until then a failure must not count as unhandled.
        request.catch(() => undefined);
        return request;
      };
      const ayahRequest = api('/v1/content/reciters?language=en');
      const chapterRequest = optional('/v1/content/chapter-reciters?language=en');
      const alQuranCloudRequest = optional('/v1/content/alquran-cloud/reciters');
      const mp3QuranRequest = optional('/v1/content/mp3quran/reciters');
      const ayahReciters = list(await ayahRequest, 'recitations')
        .map(parseReciter)
        .filter((r) => !(typeof r.id === 'number' && HIDDEN_QF_AYAH.has(r.id)));
      let reciters = ayahReciters;
      try {
        const chapterReciters = list(await chapterRequest, 'reciters')
          .map(parseChapterReciter)
          .filter(
            (reciter) =>
              reciter.source === 'qf' &&
              typeof reciter.id === 'number' &&
              POPULAR_QF_CHAPTER.has(reciter.id),
          );
        reciters = [...reciters, ...chapterReciters];
      } catch {
        // Keep the existing ayah-by-ayah list usable if chapter-audio metadata is unavailable.
      }
      const unlisted = UNLISTED_QF_CHAPTER.filter(
        (u) => !reciters.some((r) => r.source === 'qf' && r.kind === 'chapter' && r.id === u.id),
      );
      reciters = [...reciters, ...unlisted];
      try {
        const externalReciters = list(await alQuranCloudRequest, 'reciters').map(parseAlQuranCloudReciter).filter((r) => typeof r.id === 'string' && POPULAR_ALQURAN_CLOUD.has(r.id));
        reciters = [...reciters, ...externalReciters];
      } catch {
        // External catalog outages should not hide the QF-approved choices.
      }
      try {
        const mp3QuranReciters = list(await mp3QuranRequest, 'reciters')
          .map(parseMp3QuranReciter)
          .flatMap((r) => {
            const name = typeof r.id === 'number' ? POPULAR_MP3QURAN.get(r.id) : undefined;
            return name ? [{ ...r, name }] : [];
          });
        reciters = [...reciters, ...mp3QuranReciters];
      } catch {
        // mp3quran.net is optional too; its outage leaves the other catalogs in place.
      }
      return reciters;
    },
  });

export const useRecitation = (
  reciterId: ReciterId,
  chapter: number,
  kind: ReciterKind = 'ayah',
  source: ReciterSource = 'qf',
) => useQuery<AyahAudio[]>(recitationQuery(reciterId, chapter, kind, source));

export const ME_PATH = '/v1/me';
export const dailyPortionPath = (learnerId: string) => `/v1/learners/${learnerId}/daily-portion`;

export const dailyPortionQuery = (learnerId: string | null) => ({
  queryKey: ['daily-portion', learnerId],
  staleTime: LIVE_STALE_MS,
  enabled: !!learnerId,
  queryFn: async ({ signal }: { signal: AbortSignal }): Promise<DailyPortionState> =>
    // No `date`: the server resolves "today" in the stored time zone, the same day the Quran Lock
    // and doneDate() use, so the Today screen and the done tap always agree.
    parseDailyPortion(await api(dailyPortionPath(learnerId!), { signal })),
});

export const useDailyPortion = (learnerId: string | null) => useQuery<DailyPortionState>(dailyPortionQuery(learnerId));

/** `useDailyPortion` for each learner, sharing its cache; one result per id, in order. */
export const useDailyPortions = (learnerIds: string[]) =>
  useQueries({ queries: learnerIds.map((id) => dailyPortionQuery(id)) });

export const hifzSummaryPath = (learnerId: string) => `/v1/learners/${learnerId}/hifz/summary`;

export const hifzSummaryQuery = (learnerId: string | null) => ({
  queryKey: ['hifz-summary', learnerId],
  staleTime: LIVE_STALE_MS,
  enabled: !!learnerId,
  queryFn: async ({ signal }: { signal: AbortSignal }): Promise<HifzSummary> =>
    parseHifzSummary(await api(hifzSummaryPath(learnerId!), { signal })),
});

export const useHifzSummary = (learnerId: string | null) => useQuery<HifzSummary>(hifzSummaryQuery(learnerId));

/** The reflection of a 'YYYY-MM-DD' date: the same for everyone on that day. */
export const reflectionQuery = (date: string) => ({
  queryKey: ['reflection', date] as const,
  // Worked out on the phone first (the same pick as the server's), so the card never waits on the
  // network; dated 0 so the server is still asked once, and its answer wins.
  initialData: () => reflectionOn(date) ?? undefined,
  initialDataUpdatedAt: 0,
  // One reflection a day, and the key carries the day: once the server has answered, no need to ask again.
  staleTime: (query: { state: { dataUpdatedAt: number } }) => (query.state.dataUpdatedAt === 0 ? 0 : Infinity),
  queryFn: async ({ signal }: { signal: AbortSignal }): Promise<Reflection> =>
    parseReflection(await api(`/v1/reflection?date=${date}`, { signal })),
});

export const useReflection = () => useQuery<Reflection>(reflectionQuery(localDate()));

/**
 * The same ayahs already on the phone in another form: the whole surah open in the reader, or the
 * range in another translation (the translation was just changed). Shown until the right copy arrives.
 */
export function versesOnPhone(client: QueryClient, { chapter, first, last }: ReflectionRange, translationId: number): Verse[] | undefined {
  if (!chapter) return undefined;
  const surah = client
    .getQueryData<Verse[]>(['verses', chapter, translationId])
    ?.filter((v) => v.verseNumber >= first && v.verseNumber <= last);
  if (surah && surah.length > 0) return surah;
  for (const [, data] of client.getQueriesData<Verse[]>({ queryKey: ['verse-range', chapter, first, last] })) {
    if (data && data.length > 0) return data;
  }
  return undefined;
}

/** A reflection's ayahs: just that range, shown from any copy already on the phone until it arrives. */
export function useReflectionVerses(range: ReflectionRange, translationId: number) {
  const client = useQueryClient();
  return useQuery<Verse[]>({
    ...verseRangeQuery(range.chapter, range.first, range.last, translationId),
    placeholderData: () => versesOnPhone(client, range, translationId),
  });
}

/** How many coming days' reflection ayahs are fetched ahead, so a day opened offline still has its reflection. */
export const REFLECTION_DAYS_AHEAD = 2;

/** Fetches the coming days' reflection ayahs once `ready` (after today's own, so the two never compete). */
export function usePrefetchReflections(today: string, translationId: number, ready: boolean) {
  const client = useQueryClient();
  useEffect(() => {
    if (!ready) return;
    for (let d = 1; d <= REFLECTION_DAYS_AHEAD; d++) {
      const r = rangeOf(reflectionOn(dateAfter(today, d)));
      if (r.chapter) void client.prefetchQuery(verseRangeQuery(r.chapter, r.first, r.last, translationId));
    }
  }, [client, today, translationId, ready]);
}

/**
 * The learner in use: the stored choice if it is still in /v1/me, otherwise the
 * default (own adult profile, then first). Null while /v1/me has not loaded.
 */
export function useActiveLearnerId(): string | null {
  const { data: me } = useMe();
  const stored = useLearner((s) => s.learnerId);
  if (!me) return null;
  return pickDefaultLearner(me.learners, stored)?.id ?? null;
}

/**
 * Ticks today's morning or evening adhkar on the day. The server answers with the whole daily
 * portion view, which replaces the cache. It never completes the day, and it touches no lock but
 * a Child Device's (see onMutate). Offline, the write is queued (type `daily_portion_adhkar`) and the tick stays.
 */
export function useMarkAdhkar(learnerId: string | null) {
  const qc = useQueryClient();
  const key = ['daily-portion', learnerId];
  return useMutation({
    mutationFn: async (slot: 'morning' | 'evening') => {
      if (!learnerId) throw new ApiError(0, 'no_learner', 'Choose a learner first.');
      const date = doneDate(qc, learnerId);
      const path = `/v1/learners/${learnerId}/daily-portion/adhkar`;
      const requestId = createRequestId();
      const body = { slot, date, request_id: requestId };
      const { result } = await writeOrQueue(
        { type: 'daily_portion_adhkar', path, method: 'POST', body, learnerId, requestId },
        async () => parseDailyPortion(await api(path, { method: 'POST', body })),
        undefined as unknown as ReturnType<typeof parseDailyPortion>,
      );
      return result;
    },
    onMutate: async (slot: 'morning' | 'evening') => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<DailyPortionState>(key);
      // True when THIS tick opened the phone, so a refusal by the server can close it again.
      let openedLocks = false;
      if (previous) {
        qc.setQueryData<DailyPortionState>(key, {
          ...previous,
          today: { ...previous.today, [slot === 'morning' ? 'adhkarMorning' : 'adhkarEvening']: true },
        });
        // The portion was finished first and the Parent asks for the adhkar too: this tick is the
        // last thing the child lock waited for. Decided from the cache, like `useMarkDone`, so it
        // also works when the write is queued offline; the server confirms at the next sync.
        // Only today's portion counts: a cached yesterday that was completed must not open the shield.
        if (previous.today.completed && previous.today.date === doneDate(qc, learnerId)) {
          openedLocks = true;
          try {
            void Promise.resolve(markChildLockDone(learnerId, undefined, { adhkarDone: true })).catch(() => {});
          } catch {
            // ignore
          }
        }
      }
      return { previous, openedLocks };
    },
    onError: (err, _slot, ctx) => {
      if (ctx?.previous) qc.setQueryData(key, ctx.previous);
      // Same rule as `useMarkDone`: only a definite refusal closes the phone again; a network failure
      // or a server error says nothing about the tick, so the next sync decides.
      if (ctx?.openedLocks && refusedByServer(err)) {
        try {
          void Promise.resolve(clearChildLockDone(learnerId)).catch(() => {});
        } catch {
          // ignore
        }
      }
      void haptics.warn();
    },
    onSuccess: (state) => {
      // Queued offline: onMutate already ticked the cache; there is no server state yet.
      if (state) qc.setQueryData(key, state);
    },
  });
}

/** What `useMarkDone` accepts: one read ayah (a verse key) or a batch for one way. */
export type MarkDoneInput = string | { verseKeys: string[]; way?: PortionWay };

/** Errors thrown after at least one earlier chunk of a tick was saved or queued. */
const partialFailures = new WeakSet<object>();

/** A definite "no" from the server: a client error, not a timeout (408), a rate limit (429) or anything offline. */
function refusedByServer(err: unknown): boolean {
  return (
    err instanceof ApiError &&
    err.status >= 400 &&
    err.status < 500 &&
    err.status !== 408 &&
    err.status !== 429 &&
    err.code !== 'offline'
  );
}

/** The server takes at most this many keys in one done request. */
export const DONE_KEYS_PER_REQUEST = 300;

/**
 * Ticks ayat of today's portion, updating the cache optimistically. A plain verse key ticks
 * one read ayah (the original request shape). `{ verseKeys, way }` ticks many read ayat or
 * ayat of the memorize slice (way defaults to read); more than 300 keys go in several requests.
 */
export function useMarkDone(learnerId: string | null) {
  const qc = useQueryClient();
  const key = ['daily-portion', learnerId];
  return useMutation({
    mutationFn: async (input: MarkDoneInput) => {
      if (!learnerId) throw new ApiError(0, 'no_learner', 'Choose a learner first.');
      // The server's Quran Lock decides the day in daily_portion_settings.timezone, which
      // can differ from the device zone (travel, clock zone). Send the date in that zone.
      const date = doneDate(qc, learnerId);
      const path = `/v1/learners/${learnerId}/daily-portion/done`;
      const bodies: Record<string, unknown>[] = [];
      if (typeof input === 'string') {
        bodies.push({ verse_key: input, date, request_id: createRequestId() });
      } else {
        const way = input.way ?? 'read';
        for (let i = 0; i < input.verseKeys.length; i += DONE_KEYS_PER_REQUEST) {
          bodies.push({
            verse_keys: input.verseKeys.slice(i, i + DONE_KEYS_PER_REQUEST),
            way,
            date,
            request_id: createRequestId(),
          });
        }
      }
      let last: ReturnType<typeof parseDailyPortion> | undefined;
      for (const body of bodies) {
        const requestId = body.request_id as string;
        try {
          const { result } = await writeOrQueue(
            { type: 'daily_portion_done', path, method: 'POST', body, learnerId, requestId },
            async () => parseDailyPortion(await api(path, { method: 'POST', body })),
            // Offline fallback: nothing to parse optimistically; onMutate already patched the
            // local daily portion cache, so this value is not applied.
            undefined as unknown as ReturnType<typeof parseDailyPortion>,
          );
          if (result) last = result;
        } catch (err) {
          // Earlier chunks are already saved or queued: the pre-tap snapshot would undo them.
          if (body !== bodies[0] && typeof err === 'object' && err !== null) partialFailures.add(err);
          throw err;
        }
      }
      return last as ReturnType<typeof parseDailyPortion>;
    },
    onMutate: async (input: MarkDoneInput) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<DailyPortionState>(key);
      // True when THIS tap opened the locks, so a refusal by the server can close them again.
      let openedLocks = false;
      if (previous) {
        const keys = typeof input === 'string' ? [input] : input.verseKeys;
        const way = typeof input === 'string' ? 'read' : (input.way ?? 'read');
        const { state: next, completedNow } = applyTicks(previous, keys, way);
        if (next !== previous) {
          qc.setQueryData<DailyPortionState>(key, next);
          // The day just completed on this tap: lift Quran Lock locally right away. The done
          // write is in the outbox, so the server reconciles on the next check-in. Must never
          // throw into the mutation, and is a no-op when no lock is active here.
          if (completedNow) {
            openedLocks = true;
            try {
              void Promise.resolve(unlockForToday(Date.now, learnerId ?? undefined)).catch(() => {});
            } catch {
              // ignore
            }
            // Same for the iPhone self-lock, when this Learner owns it. Either way of finishing
            // the day (reading or memorizing) opens it.
            try {
              void Promise.resolve(markSelfLockDone(learnerId)).catch(() => {});
            } catch {
              // ignore
            }
            // And the child lock of a Child Device's iPhone, for the Learner it was set up for.
            try {
              // With the Parent's "Adhkar counts too" on, the phone opens only once an adhkar is ticked.
              // Only today's ticks count: a saved yesterday (the app left open past midnight) holds yesterday's.
              const adhkarDone =
                next.today.date === doneDate(qc, learnerId) && !!(next.today.adhkarMorning || next.today.adhkarEvening);
              void Promise.resolve(markChildLockDone(learnerId, undefined, { adhkarDone })).catch(() => {});
            } catch {
              // ignore
            }
          }
        }
      }
      return { previous, openedLocks };
    },
    onError: (err, _key, ctx) => {
      const partial = typeof err === 'object' && err !== null && partialFailures.has(err);
      if (partial) {
        // Some chunks went through: show what the server really has instead of the old snapshot.
        void qc.invalidateQueries({ queryKey: key });
      } else if (ctx?.previous) {
        qc.setQueryData(key, ctx.previous);
      }
      // The server said no to the tap that opened the iPhone locks: close them again, or they would
      // stay open all day. A network failure, a timeout, a server error or a partly saved batch says
      // nothing about the done mark, so those keep it (the next sync decides).
      if (ctx?.openedLocks && !partial && refusedByServer(err)) {
        try {
          void Promise.resolve(clearSelfLockDone(learnerId)).catch(() => {});
        } catch {
          // ignore
        }
        try {
          void Promise.resolve(clearChildLockDone(learnerId)).catch(() => {});
        } catch {
          // ignore
        }
      }
      void haptics.warn();
    },
    onSuccess: (state, _key, ctx) => {
      // Queued offline: onMutate already patched the cache; there is no server state yet.
      if (!state) return;
      // Still cached means the session lives (sign-out clears the cache); a cold cache never celebrates.
      const live = ctx?.previous !== undefined && qc.getQueryData(key) !== undefined;
      qc.setQueryData(key, state);
      // Prefix match: refreshes the 7-day (Today) and 14-day (Family) history alike.
      void qc.invalidateQueries({ queryKey: ['daily-portion-history', learnerId] });
      void qc.invalidateQueries({ queryKey: ['reading-stats', learnerId] });
      // The goal flipped to met on this tap: open "session complete", once per learner per day.
      if (live && learnerId && ctx.previous?.today.completed !== true && state.today.completed) {
        const celebration = useCelebration.getState();
        const date = doneDate(qc, learnerId);
        if (celebration.shouldShow(learnerId, date)) {
          celebration.markShown(learnerId, date);
          router.push('/done');
        }
      }
    },
  });
}
