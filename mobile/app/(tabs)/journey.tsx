import { JourneySwift } from '../../src/screens/journey/JourneySwift';
import { JourneyNative } from '../../src/screens/journey/JourneyNative';
import { GuestProgress } from '../../src/features/guest/GuestTabs';
import { useIsGuest } from '../../src/state/auth';
import { swiftUIScreens } from '../../src/ui/swift/available';

/** Journey dashboard (QHVLE Phase 5): SwiftUI on iOS, React Native elsewhere. */
export default function Journey() {
  const guest = useIsGuest();
  if (guest) return <GuestProgress />;
  return swiftUIScreens() ? <JourneySwift /> : <JourneyNative />;
}
