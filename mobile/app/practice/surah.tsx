import { WordsBySurah } from '../../src/features/practice/WordsBySurah';
import { WordsBySurahSwift } from '../../src/features/practice/swift/WordsBySurahSwift';
import { swiftUIScreens } from '../../src/ui/swift/available';

/** SwiftUI on iOS (Practice spec §4); the React Native screen everywhere else. */
export default function PracticeSurahRoute() {
  return swiftUIScreens() ? <WordsBySurahSwift /> : <WordsBySurah />;
}
