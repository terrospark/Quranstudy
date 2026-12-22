import { LearnGuest, LearnNative } from '../../src/screens/learn/LearnNative';
import { useIsGuest } from '../../src/state/auth';

/**
 * The Learn tab: the Arabic Ladder (ADR 0022), then Al-Fātiḥah, taught ayah by ayah (ADR 0010).
 * The same React Native screen on every platform. A guest climbs the ladder too, and sees the page
 * undyed.
 */
export default function Learn() {
  const guest = useIsGuest();
  return guest ? <LearnGuest /> : <LearnNative />;
}
