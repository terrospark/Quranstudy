import { CustomizeNative } from '../src/features/settings/CustomizeNative';
import { CustomizeSwift } from '../src/screens/settings/CustomizeSwift';
import { swiftUIScreens } from '../src/ui/swift/available';

/** Every appearance choice in one place (brief §5): SwiftUI on iOS, React Native elsewhere. */
export default function CustomizeRoute() {
  return swiftUIScreens() ? <CustomizeSwift /> : <CustomizeNative />;
}
