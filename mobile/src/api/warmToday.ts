import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useLearner } from '../state/learner';
import { weekHistoryQuery } from './family';
import { hifzDueQuery } from './hifz';
import { dailyPortionQuery, useActiveLearnerId } from './queries';
import { quranLessonProgressQuery } from './quranLessons';
import { readingStatsQuery } from './reading';

/**
 * Asks for what Today shows about one learner, all at once. The same queries Today reads, so nothing is
 * fetched twice; fresh answers are not fetched again.
 */
export function warmToday(qc: QueryClient, learnerId: string): void {
  void qc.prefetchQuery(dailyPortionQuery(learnerId));
  void qc.prefetchQuery(readingStatsQuery(learnerId));
  void qc.prefetchQuery(weekHistoryQuery(learnerId));
  void qc.prefetchQuery(hifzDueQuery(learnerId));
  void qc.prefetchQuery(quranLessonProgressQuery(learnerId));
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
