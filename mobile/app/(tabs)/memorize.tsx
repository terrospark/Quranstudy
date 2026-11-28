import { copy } from '../../src/copy';
import { GuestPractice } from '../../src/features/guest/GuestTabs';
import { MemorizeTabNative } from '../../src/screens/practice/MemorizeTabNative';
import { MemorizeTabSwift } from '../../src/screens/practice/MemorizeTabSwift';
import { useIsGuest } from '../../src/state/auth';
import { swiftUIScreens } from '../../src/ui/swift/available';

/** Memorize tab: recite aloud, then progress and review one tap away. SwiftUI on iOS. */
export default function Memorize() {
  const guest = useIsGuest();
  if (guest) return <GuestPractice title={copy.tabMemorize} />;
  return swiftUIScreens() ? <MemorizeTabSwift /> : <MemorizeTabNative />;
}
