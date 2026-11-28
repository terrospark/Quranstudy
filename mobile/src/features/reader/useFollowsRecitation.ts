import { reciterTiming } from './popularReciters';
import { useReaderSettings } from './readerSettings';

/**
 * Whether Mushaf and Freeroam highlight (and turn to) the ayah being recited: the Learner can turn it
 * off for non-stop listening, and an untimed whole-surah recording cannot say where each ayah is.
 */
export function useFollowsRecitation(): boolean {
  const follow = useReaderSettings((s) => s.followRecitation);
  const timed = useReaderSettings((s) => reciterTiming(s.reciterId, s.reciterKind, s.reciterSource) !== 'none');
  return follow && timed;
}
