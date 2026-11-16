import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { haptics } from '../haptics';
import { useCelebration, useLearner } from '../state/learner';
import { ApiError, api } from './client';
import {
  parseAyahAudio,
  parseChapter,
  parseHifzSummary,
  parseJuz,
  parseMe,
  parsePagination,
  parseReciter,
  parseReflection,
  pickDefaultLearner,
  parseVersePage,
  parseWird,
} from './parse';
import type { AyahAudio, Chapter, HifzSummary, Juz, Me, Reciter, Reflection, Verse, WirdState } from './types';

import { localDate } from './dates';

type Json = Record<string, unknown>;
const list = (body: unknown, key: string): unknown[] => {
  const v = (body as Json | null | undefined)?.[key];
  return Array.isArray(v) ? v : [];
};

export { localDate };

/**
 * How long learner data counts as fresh. Mutations invalidate what they change,
 * so this only stops refetches on every mount and tab switch.
 */
export const LIVE_STALE_MS = 60_000;

export const useMe = () =>
  useQuery<Me>({
    queryKey: ['me'],
    staleTime: LIVE_STALE_MS,
    queryFn: async () => parseMe(await api('/v1/me')),
  });

export const useChapters = () =>
  useQuery<Chapter[]>({
    queryKey: ['chapters'],
    staleTime: Infinity,
    queryFn: async () =>
      list(await api('/v1/content/chapters?language=en'), 'chapters').map(parseChapter),
  });

export const useJuzs = () =>
  useQuery<Juz[]>({
    queryKey: ['juzs'],
    staleTime: Infinity,
    queryFn: async () => {
      // The API may list a juz more than once; keep the first of each number.
      const seen = new Set<number>();
      return list(await api('/v1/content/juzs'), 'juzs')
        .map(parseJuz)
        .filter((j) => !seen.has(j.number) && !!seen.add(j.number));
    },
  });

export const useVerses = (chapter: number, translationId = 20) =>
  useQuery<Verse[]>({
    queryKey: ['verses', chapter, translationId],
    staleTime: Infinity,
    // A malformed key gives chapter 0; never ask the API for it.
    enabled: chapter > 0,
    queryFn: async ({ signal }) => {
      const verses: Verse[] = [];
      let page: number | null = 1;
      while (page !== null) {
        const res = parseVersePage(
          await api(
            `/v1/content/chapters/${chapter}/verses?language=en&translations=${translationId}&page=${page}&per_page=50`,
            { signal },
          ),
        );
        verses.push(...res.verses);
        const next: number | null = res.pagination.nextPage;
        page = next !== null && next > page ? next : null;
      }
      return verses;
    },
  });

/** Verses on a mushaf page, used to resolve page navigation to its first ayah. */
export const usePageVerses = (pageNumber: number, translationId = 20) =>
  useQuery<Verse[]>({
    queryKey: ['page-verses', pageNumber, translationId],
    staleTime: Infinity,
    enabled: Number.isInteger(pageNumber) && pageNumber >= 1 && pageNumber <= 604,
    queryFn: async ({ signal }) => {
      const res = parseVersePage(
        await api(`/v1/content/pages/${pageNumber}/verses?language=en&translations=${translationId}`, { signal }),
      );
      return res.verses;
    },
  });

export const useReciters = () =>
  useQuery<Reciter[]>({
    queryKey: ['reciters'],
    staleTime: Infinity,
    queryFn: async () =>
      list(await api('/v1/content/reciters?language=en'), 'recitations').map(parseReciter),
  });

export const useRecitation = (reciterId: number, chapter: number) =>
  useQuery<AyahAudio[]>({
    queryKey: ['recitation', reciterId, chapter],
    staleTime: Infinity,
    queryFn: async ({ signal }) => {
      const files: AyahAudio[] = [];
      let page: number | null = 1;
      while (page !== null) {
        const body: unknown = await api(
          `/v1/content/recitations/${reciterId}/chapters/${chapter}?page=${page}&per_page=50`,
          { signal },
        );
        files.push(...list(body, 'audio_files').map(parseAyahAudio));
        const next: number | null = parsePagination((body as Json | null)?.pagination).nextPage;
        page = next !== null && next > page ? next : null;
      }
      return files;
    },
  });

const wirdQuery = (learnerId: string | null) => ({
  queryKey: ['wird', learnerId],
  staleTime: LIVE_STALE_MS,
  enabled: !!learnerId,
  queryFn: async ({ signal }: { signal: AbortSignal }): Promise<WirdState> =>
    parseWird(await api(`/v1/learners/${learnerId}/wird?date=${localDate()}`, { signal })),
});

export const useWird = (learnerId: string | null) => useQuery<WirdState>(wirdQuery(learnerId));

/** `useWird` for each learner, sharing its cache; one result per id, in order. */
export const useWirds = (learnerIds: string[]) =>
  useQueries({ queries: learnerIds.map((id) => wirdQuery(id)) });

export const useHifzSummary = (learnerId: string | null) =>
  useQuery<HifzSummary>({
    queryKey: ['hifz-summary', learnerId],
    staleTime: LIVE_STALE_MS,
    enabled: !!learnerId,
    queryFn: async ({ signal }) =>
      parseHifzSummary(await api(`/v1/learners/${learnerId}/hifz/summary`, { signal })),
  });

export const useReflection = () =>
  useQuery<Reflection>({
    queryKey: ['reflection', localDate()],
    queryFn: async ({ signal }) =>
      parseReflection(await api(`/v1/reflection?date=${localDate()}`, { signal })),
  });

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

/** Marks one ayah of today's portion as read, updating the cache optimistically. */
export function useMarkDone(learnerId: string | null) {
  const qc = useQueryClient();
  const key = ['wird', learnerId];
  return useMutation({
    mutationFn: async (verseKey: string) => {
      if (!learnerId) throw new ApiError(0, 'no_learner', 'Choose a learner first.');
      return parseWird(
        await api(`/v1/learners/${learnerId}/wird/done`, {
          method: 'POST',
          body: { verse_key: verseKey, date: localDate() },
        }),
      );
    },
    onMutate: async (verseKey: string) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<WirdState>(key);
      if (previous?.portion && !previous.portion.done.includes(verseKey)) {
        qc.setQueryData<WirdState>(key, {
          ...previous,
          portion: {
            ...previous.portion,
            done: [...previous.portion.done, verseKey],
            remaining: Math.max(0, previous.portion.remaining - 1),
          },
        });
      }
      return { previous };
    },
    onError: (_err, _key, ctx) => {
      if (ctx?.previous) qc.setQueryData(key, ctx.previous);
      void haptics.warn();
    },
    onSuccess: (state, _key, ctx) => {
      // Still cached means the session lives (sign-out clears the cache); a cold cache never celebrates.
      const live = ctx?.previous !== undefined && qc.getQueryData(key) !== undefined;
      qc.setQueryData(key, state);
      // Prefix match: refreshes the 7-day (Today) and 14-day (Family) history alike.
      void qc.invalidateQueries({ queryKey: ['wird-history', learnerId] });
      void qc.invalidateQueries({ queryKey: ['reading-stats', learnerId] });
      // The goal flipped to met on this tap: open "session complete", once per learner per day.
      if (live && learnerId && ctx.previous?.today.completed !== true && state.today.completed) {
        const celebration = useCelebration.getState();
        const date = localDate();
        if (celebration.shouldShow(learnerId, date)) {
          celebration.markShown(learnerId, date);
          router.push('/done');
        }
      }
    },
  });
}
