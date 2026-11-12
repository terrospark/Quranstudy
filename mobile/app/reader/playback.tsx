import { PlaybackSheet } from '../../src/features/reader/PlaybackSheet';
import { PlaybackSheetSwift } from '../../src/features/reader/swift/PlaybackSheetSwift';
import { swiftUIScreens } from '../../src/ui/swift/available';

/** SwiftUI on iOS (Reader spec §4); the React Native sheet everywhere else. */
export default function PlaybackRoute() {
  return swiftUIScreens() ? <PlaybackSheetSwift /> : <PlaybackSheet />;
}
