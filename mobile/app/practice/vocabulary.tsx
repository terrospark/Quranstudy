import { WordsHome } from '../../src/features/practice/WordsHome';
import { WordsHomeSwift } from '../../src/features/practice/swift/WordsHomeSwift';
import { swiftUIScreens } from '../../src/ui/swift/available';

/** Words home, opened from the Learn tab. SwiftUI on iOS; the React Native screen everywhere else. */
export default function PracticeVocabularyRoute() {
  return swiftUIScreens() ? <WordsHomeSwift /> : <WordsHome />;
}
