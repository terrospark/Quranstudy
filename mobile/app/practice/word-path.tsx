import { WordPathScreen } from '../../src/features/practice/WordPathScreen';
import { WordPathSwift } from '../../src/features/practice/swift/WordPathSwift';
import { swiftUIScreens } from '../../src/ui/swift/available';

/** Word Path uses native SwiftUI where available and the React Native renderer everywhere else. */
export default function WordPathRoute() {
  return swiftUIScreens() ? <WordPathSwift /> : <WordPathScreen />;
}
