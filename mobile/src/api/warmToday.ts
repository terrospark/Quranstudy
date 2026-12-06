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
export function warmToday(qc: QueryClient, learnerId: string): void {
  const paths = [
    ME_PATH,
    dailyPortionPath(learnerId),
    readingStatsPath(learnerId),
    weekHistoryPath(learnerId),
    hifzDuePath(learnerId),
    quranLessonProgressPath(learnerId),
    hifzSummaryPath(learnerId),
    hifzListPath(learnerId),
  ];
  expectBatched(
    paths,
    api<{ results?: Record<string, BatchedAnswer> }>('/v1/batch', { method: 'POST', body: { paths } }).then(
      (r) => r.results,
      () => undefined,
    ),
  );
  void qc.prefetchQuery(dailyPortionQuery(learnerId));
  void qc.prefetchQuery(readingStatsQuery(learnerId));
  void qc.prefetchQuery(weekHistoryQuery(learnerId));
  void qc.prefetchQuery(hifzDueQuery(learnerId));
  void qc.prefetchQuery(quranLessonProgressQuery(learnerId));
  void qc.prefetchQuery(hifzSummaryQuery(learnerId));
  void qc.prefetchQuery(hifzListQuery(learnerId));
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
