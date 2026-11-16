import { ReadNative } from '../../src/screens/read/ReadNative';
import { ReadSwift } from '../../src/screens/read/ReadSwift';
import { swiftUIScreens } from '../../src/ui/swift/available';

/** SwiftUI on iOS; React Native elsewhere. */
export default function Read() {
  return swiftUIScreens() ? <ReadSwift /> : <ReadNative />;
}
