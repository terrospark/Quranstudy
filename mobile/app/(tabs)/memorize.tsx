import { copy } from '../../src/copy';
import { GuestPractice } from '../../src/features/guest/GuestTabs';
import { MemorizeOrbits } from '../../src/screens/practice/MemorizeOrbits';
import { useIsGuest } from '../../src/state/auth';

/** Memorize tab: the learner's hifz as a turning sky, and today's session in a teacher's order. */
export default function Memorize() {
  const guest = useIsGuest();
  if (guest) return <GuestPractice title={copy.tabMemorize} />;
  return <MemorizeOrbits />;
}
