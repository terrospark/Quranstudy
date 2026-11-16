import { ReciterSheet } from '../../src/features/reader/ReciterSheet';
import { ReciterSheetSwift } from '../../src/features/reader/swift/ReciterSheetSwift';
import { swiftUIScreens } from '../../src/ui/swift/available';

/** SwiftUI on iOS (Reader spec §4); the React Native sheet everywhere else. */
export default function ReciterRoute() {
  return swiftUIScreens() ? <ReciterSheetSwift /> : <ReciterSheet />;
}
