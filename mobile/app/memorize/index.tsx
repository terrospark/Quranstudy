import { MemorizeSwift } from '../../src/screens/practice/MemorizeSwift';
import { MemorizeWorkspaceNative } from '../../src/screens/practice/MemorizeWorkspaceNative';
import { swiftUIScreens } from '../../src/ui/swift/available';

/** Standalone Memorize screen: SwiftUI on iOS, React Native elsewhere. */
export default function MemorizeIndex() {
  return swiftUIScreens() ? <MemorizeSwift showBack /> : <MemorizeWorkspaceNative />;
}
