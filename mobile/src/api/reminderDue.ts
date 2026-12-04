// Due counts the reminder planner needs: today's and tomorrow's. Only counts, no rows are kept.
import { useQueries } from '@tanstack/react-query';
import { api } from './client';
import { localDate } from './dates';
import { LIVE_STALE_MS } from './queries';
import { parseDueQueue } from './reviewQueue';

export interface DueCount {
  /** Hifz due + FSRS due. */
  total: number;
  hifz: number;
}

/** Hifz due + FSRS due (words, vocab records, grammar) on `date`. Hifz caps at 200 and FSRS at 100 server-side. */
export async function fetchDueCount(learnerId: string, date: string, signal?: AbortSignal): Promise<DueCount> {
  const reviewParams = new URLSearchParams({ date, limit: '100', include: 'grammar_item' });
  const [hifzBody, reviewsBody] = await Promise.all([
    api<{ due?: unknown }>(`/v1/learners/${learnerId}/hifz/due?${new URLSearchParams({ date })}`, { signal }),
    api<unknown>(`/v1/learners/${learnerId}/reviews/due?${reviewParams}`, { signal }),
  ]);
  // A body without a `due` array is malformed: fail (the hook then reports null) rather than count it as 0.
  if (!Array.isArray(hifzBody?.due)) throw new Error('Unexpected hifz due response');
  const hifz = hifzBody.due.length;
  return { total: hifz + parseDueQueue(reviewsBody).length, hifz };
}

// Built from local calendar parts, so a 23- or 25-hour daylight-saving day cannot skip or repeat a date.
const tomorrowDate = () => {
  const n = new Date();
  return localDate(new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1));
};

/**
 * Today's and tomorrow's counts. The one query is keyed under 'reviews-due', so anything that
 * invalidates ['reviews-due', learnerId] refreshes it: the Hifz and word review mutations in
 * api/hifz.ts and api/vocab.ts, ReviewSession on leave, and plan generation.
 */
export function useReminderDueCounts(
  learnerId: string | null,
  enabled: boolean,
): { today: DueCount | null; tomorrow: DueCount | null } {
  const dates = [localDate(), tomorrowDate()];
  const [today, tomorrow] = useQueries({
    queries: dates.map((date) => ({
      queryKey: ['reviews-due', learnerId, 'reminder', date],
      enabled: enabled && !!learnerId,
      staleTime: LIVE_STALE_MS,
      queryFn: ({ signal }: { signal?: AbortSignal }) => fetchDueCount(learnerId as string, date, signal),
    })),
  });
  return { today: today.data ?? null, tomorrow: tomorrow.data ?? null };
}
