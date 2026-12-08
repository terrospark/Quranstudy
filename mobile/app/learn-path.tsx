import { LearnPathNative } from '../src/screens/learn/LearnPathNative';
import { LearnPathSwift } from '../src/screens/learn/LearnPathSwift';
import { swiftUIScreens } from '../src/ui/swift/available';

/** The whole Learn path, one push from the Learn home: SwiftUI on iOS, React Native elsewhere. */
export default function LearnPathRoute() {
  return swiftUIScreens() ? <LearnPathSwift /> : <LearnPathNative />;
}
