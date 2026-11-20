import { JourneySwift } from '../../src/screens/journey/JourneySwift';
import { JourneyNative } from '../../src/screens/journey/JourneyNative';
import { swiftUIScreens } from '../../src/ui/swift/available';

/** Journey dashboard (QHVLE Phase 5): SwiftUI on iOS, React Native elsewhere. */
export default function Journey() {
  return swiftUIScreens() ? <JourneySwift /> : <JourneyNative />;
}
