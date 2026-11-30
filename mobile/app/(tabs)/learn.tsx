import { copy } from '../../src/copy';
import { GuestPractice } from '../../src/features/guest/GuestTabs';
import { LearnNative } from '../../src/screens/learn/LearnNative';
import { LearnSwift } from '../../src/screens/learn/LearnSwift';
import { useIsGuest } from '../../src/state/auth';
import { swiftUIScreens } from '../../src/ui/swift/available';

/** Lessons, word practice and grammar. SwiftUI on iOS; the React Native screen everywhere else. */
export default function Learn() {
  const guest = useIsGuest();
  if (guest) return <GuestPractice title={copy.tabLearn} />;
  return swiftUIScreens() ? <LearnSwift /> : <LearnNative />;
}
