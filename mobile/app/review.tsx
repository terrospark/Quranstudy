import { router } from 'expo-router';
import { useCallback } from 'react';
import { useActiveLearnerId } from '../src/api/queries';
import { ReviewSession } from '../src/features/review/ReviewSession';

export default function Review() {
  const learnerId = useActiveLearnerId();
  const exit = useCallback(() => (router.canGoBack() ? router.back() : router.replace('/memorize')), []);
  // A new learner starts a new session rather than reusing another learner's queue.
  return <ReviewSession key={learnerId ?? 'none'} learnerId={learnerId} onExit={exit} />;
}
