import { MemorizeSwift } from "../../src/screens/practice/MemorizeSwift";
import { HifzProfileScreen } from "../../src/screens/practice/HifzProfileScreen";
import { swiftUIScreens } from "../../src/ui/swift/available";

/** Standalone Memorize screen: SwiftUI on iOS, React Native elsewhere. */
export default function MemorizeIndex() {
  return swiftUIScreens() ? <MemorizeSwift showBack /> : <HifzProfileScreen />;
}
