import { GrammarHome } from '../../src/features/grammar/GrammarHome';
import { GrammarHomeSwift } from '../../src/features/grammar/swift/GrammarHomeSwift';
import { swiftUIScreens } from '../../src/ui/swift/available';

/** Grammar home: SwiftUI on iOS, the React Native screen everywhere else. */
export default function GrammarRoute() {
  return swiftUIScreens() ? <GrammarHomeSwift /> : <GrammarHome />;
}
