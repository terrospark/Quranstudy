import { useActiveLearnerId } from '../../src/api/queries';
import { Loading, TodayRound } from '../../src/features/practice/today/TodayRound';
import { router } from '../../src/navigation/router';

const close = () => (router.canGoBack() ? router.back() : router.replace('/practice/vocabulary' as never));

/** Today's words. A change of Learner opens that Learner's own round. */
export default function TodayRoute() {
  const learnerId = useActiveLearnerId();
  return learnerId ? <TodayRound key={learnerId} learnerId={learnerId} onClose={close} /> : <Loading onClose={close} />;
}
