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
  const hifz = Array.isArray(hifzBody?.due) ? hifzBody.due.length : 0;
  return { total: hifz + parseDueQueue(reviewsBody).length, hifz };
}

const tomorrowDate = () => localDate(new Date(Date.now() + 86_400_000));

/** Today's and tomorrow's counts. Query keys start with 'hifz-due' and 'reviews-due' so existing invalidations refresh them. */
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
