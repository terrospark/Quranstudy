import { MemorizeSwift } from '../src/screens/practice/MemorizeSwift';
import { MemorizeWorkspaceNative } from '../src/screens/practice/MemorizeWorkspaceNative';
import { swiftUIScreens } from '../src/ui/swift/available';

/** Dedicated Hifz memorization workspace (no collision with the Practice tab). */
export default function HifzRoute() {
  return swiftUIScreens() ? <MemorizeSwift showBack /> : <MemorizeWorkspaceNative />;
}
