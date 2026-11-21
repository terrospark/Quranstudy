import { swiftUIScreens } from '../../src/ui/swift/available';
import { HifzSwift } from '../../src/screens/hifz/HifzSwift';
import { HifzNative } from '../../src/features/memorize/HifzNative';

/** Tab 3: Hifz. SwiftUI on iOS, React Native on Android. */
export default function HifzTab() {
  return swiftUIScreens() ? <HifzSwift /> : <HifzNative />;
}
