import { MemorizeSwift } from "../src/screens/practice/MemorizeSwift";
import { HifzProfileScreen } from "../src/screens/practice/HifzProfileScreen";
import { swiftUIScreens } from "../src/ui/swift/available";

/** Dedicated Hifz memorization workspace (no collision with the Practice tab). */
export default function HifzRoute() {
  return swiftUIScreens() ? <MemorizeSwift showBack /> : <HifzProfileScreen />;
}
