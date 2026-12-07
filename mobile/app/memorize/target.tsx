import { useLocalSearchParams } from 'expo-router';
import { useActiveLearnerId } from '../../src/api/queries';
import { TargetForm } from '../../src/features/family/TargetForm';

/**
 * The memorization target sheet for the learner using the app, opened from the memorizing page.
 * Its own route, so it does not depend on the family screens (hidden in the MVP, and never on a
 * child's phone). An `id` param picks another learner, as /family/target does.
 */
export default function MemorizeTargetRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const active = useActiveLearnerId();
  const learnerId = id || active;
  return learnerId ? <TargetForm learnerId={learnerId} /> : null;
}
