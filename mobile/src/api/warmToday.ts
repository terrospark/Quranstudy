import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useLearner } from '../state/learner';
import { expectBatched, type BatchedAnswer } from './batched';
import { api } from './client';
import { weekHistoryPath, weekHistoryQuery } from './family';
import { hifzDuePath, hifzDueQuery, hifzListPath, hifzListQuery } from './hifz';
import {
  dailyPortionPath,
  dailyPortionQuery,
  hifzSummaryPath,
  hifzSummaryQuery,
  LIVE_STALE_MS,
  ME_PATH,
  useActiveLearnerId,
} from './queries';
import { quranLessonProgressPath, quranLessonProgressQuery } from './quranLessons';
import { readingStatsPath, readingStatsQuery } from './reading';

/**
 * Asks for what Today shows about one learner, what Memorize needs before it can draw its sky and pick a
 * passage, and the account, in one request: one round trip instead of eight (the server's limit). Each query then takes its answer from the batch (see `api()`); if the batch fails, or an older
 * server has no /v1/batch, each asks on its own as before.
 */
function todayPaths(learnerId: string): string[] {
  return [
    ME_PATH,
    dailyPortionPath(learnerId),
    readingStatsPath(learnerId),
    weekHistoryPath(learnerId),
    hifzDuePath(learnerId),
    quranLessonProgressPath(learnerId),
    hifzSummaryPath(learnerId),
    hifzListPath(learnerId),
  ];
}

function batchToday(learnerId: string): void {
  const paths = todayPaths(learnerId);
  expectBatched(
    paths,
    api<{ results?: Record<string, BatchedAnswer> }>('/v1/batch', { method: 'POST', body: { paths } }).then(
      (r) => r.results,
      () => undefined,
    ),
  );
}

export function warmToday(qc: QueryClient, learnerId: string): void {
  batchToday(learnerId);
  void qc.prefetchQuery(dailyPortionQuery(learnerId));
  void qc.prefetchQuery(readingStatsQuery(learnerId));
  void qc.prefetchQuery(weekHistoryQuery(learnerId));
  void qc.prefetchQuery(hifzDueQuery(learnerId));
  void qc.prefetchQuery(quranLessonProgressQuery(learnerId));
  void qc.prefetchQuery(hifzSummaryQuery(learnerId));
  void qc.prefetchQuery(hifzListQuery(learnerId));
}

/**
 * Coming back to the app after a minute or more refreshes everything on screen at once. Called just
 * before React Query is told the app is in front, so those refreshes take their answers from one
 * batch instead of each making its own round trip. Does nothing when the data is still fresh (no
 * refresh is coming) or no one is signed in.
 */
export function batchTodayOnReturn(qc: QueryClient): void {
  const learnerId = useLearner.getState().lastActive;
  if (!learnerId) return;
  const updatedAt = qc.getQueryState(dailyPortionQuery(learnerId).queryKey)?.dataUpdatedAt ?? 0;
  if (!updatedAt || Date.now() - updatedAt < LIVE_STALE_MS) return;
  batchToday(learnerId);
}

/**
 * Without a saved /v1/me, Today learns who it is for only after /v1/me answers, and then asks for their day:
 * two round trips. The learner it showed last time is remembered, so a signed-in cold start asks for their
 * day alongside /v1/me. If /v1/me picks someone else, Today asks for them as usual.
 */
export function useWarmToday(signedIn: boolean): void {
  const qc = useQueryClient();
  const active = useActiveLearnerId();
  const lastActive = useLearner((s) => s.lastActive);
  const rememberActive = useLearner((s) => s.rememberActive);

  useEffect(() => {
    if (active) rememberActive(active);
  }, [active, rememberActive]);

  // Once per launch: later learner switches are Today's own business. The saved learner may load after
  // the sign-in check, so this waits for both.
  const warmed = useRef(false);
  useEffect(() => {
    if (warmed.current || !signedIn || !lastActive) return;
    warmed.current = true;
    warmToday(qc, lastActive);
  }, [signedIn, lastActive, qc]);
}
