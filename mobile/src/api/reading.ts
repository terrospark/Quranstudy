import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, api } from './client';
import { parseReadingStats } from './parse';
import { LIVE_STALE_MS, localDate } from './queries';
import type { ChapterRead, ReadingStats } from './types';

export const useReadingStats = (learnerId: string | null) =>
  useQuery<ReadingStats>({
    queryKey: ['reading-stats', learnerId],
    staleTime: LIVE_STALE_MS,
    enabled: !!learnerId,
    queryFn: async ({ signal }) => parseReadingStats(await api(`/v1/learners/${learnerId}/reading/stats`, { signal })),
  });

/** Adds foreground reader seconds to today. Background bookkeeping: failures stay silent. */
export function useLogReadingTime(learnerId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (seconds: number) => {
      if (!learnerId) throw new ApiError(0, 'no_learner', 'Choose a learner first.');
      return api(`/v1/learners/${learnerId}/reading/time`, { method: 'POST', body: { date: localDate(), seconds } });
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['reading-stats', learnerId] }),
  });
}

/** Reads by surah number. */
export function chapterReads(stats: ReadingStats | undefined): Map<number, ChapterRead> {
  return new Map((stats?.chapters ?? []).map((c) => [c.chapter, c]));
}

/** The most recently read surahs, newest first. */
export function recentReads(stats: ReadingStats | undefined, limit = 5): ChapterRead[] {
  return [...(stats?.chapters ?? [])]
    .sort((a, b) => (a.lastDate < b.lastDate ? 1 : a.lastDate > b.lastDate ? -1 : a.chapter - b.chapter))
    .slice(0, limit);
}
