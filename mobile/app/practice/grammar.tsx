import { GrammarRouteScreen } from '../../src/features/grammar/GrammarRoute';
import { GrammarRouteSwift } from '../../src/features/grammar/swift/GrammarRouteSwift';
import { swiftUIScreens } from '../../src/ui/swift';

/** Grammar is the Madinah Route, Book 1 (ADR 0016), in SwiftUI on iOS (ADR 0019). */
export default function GrammarPage() {
  return swiftUIScreens() ? <GrammarRouteSwift /> : <GrammarRouteScreen />;
}
