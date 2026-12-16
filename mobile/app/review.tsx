import { router } from '../src/navigation/router';
import { useCallback } from 'react';
import { localDate } from '../src/api/dates';
import { useActiveLearnerId, useDailyPortion } from '../src/api/queries';
import { ReviewSession } from '../src/features/review/ReviewSession';
import { goNext } from '../src/features/session/navigate';
import { SessionBar, useSessionBarVisible } from '../src/features/session/SessionBar';
import { useDailySession } from '../src/state/dailySession';

export default function Review() {
  const learnerId = useActiveLearnerId();
  const exit = useCallback(() => (router.canGoBack() ? router.back() : router.replace('/memorize')), []);
  // Inside the guided session the review is one step: finishing it moves on, closing it early does not.
  const inSession = useSessionBarVisible('review');
  const goalMet = !!useDailyPortion(learnerId).data?.today.completed;
  const finish = useCallback(() => {
    if (!learnerId) return;
    useDailySession.getState().complete(learnerId, 'review');
    goNext(learnerId, localDate(), { readRoute: '/reader/1', goalMet });
  }, [learnerId, goalMet]);

  // A new learner starts a new session rather than reusing another learner's queue.
  return (
    <ReviewSession
      key={learnerId ?? 'none'}
      learnerId={learnerId}
      onExit={exit}
      onFinish={inSession ? finish : undefined}
      banner={inSession ? <SessionBar step="review" /> : undefined}
    />
  );
}
