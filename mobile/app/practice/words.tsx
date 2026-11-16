import { AllWords } from '../../src/features/practice/AllWords';
import { AllWordsSwift } from '../../src/features/practice/swift/AllWordsSwift';
import { swiftUIScreens } from '../../src/ui/swift/available';

/** SwiftUI on iOS (Practice spec §4); the React Native screen everywhere else. */
export default function PracticeWordsRoute() {
  return swiftUIScreens() ? <AllWordsSwift /> : <AllWords />;
}
