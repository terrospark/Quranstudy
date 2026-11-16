import { LengthSheet } from '../../src/features/practice/LengthSheet';
import { LengthSheetSwift } from '../../src/features/practice/swift/LengthSheetSwift';
import { swiftUIScreens } from '../../src/ui/swift/available';

/** SwiftUI on iOS (Practice spec §4); the React Native sheet everywhere else. */
export default function PracticeLengthRoute() {
  return swiftUIScreens() ? <LengthSheetSwift /> : <LengthSheet />;
}
