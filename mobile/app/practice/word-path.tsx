import { Redirect } from 'expo-router';
import { flags } from '../../src/config/flags';
import { WordPathScreen } from '../../src/features/practice/WordPathScreen';
import { WordPathSwift } from '../../src/features/practice/swift/WordPathSwift';
import { swiftUIScreens } from '../../src/ui/swift/available';

/** Word Path uses native SwiftUI where available and the React Native renderer everywhere else. */
export default function WordPathRoute() {
  if (!flags.wordPath) return <Redirect href="/(tabs)/today" />;
  return swiftUIScreens() ? <WordPathSwift /> : <WordPathScreen />;
}
