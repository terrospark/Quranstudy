import { PlaybackSheet } from '../../src/features/reader/PlaybackSheet';
import { PlaybackSheetSwift } from '../../src/features/reader/swift/PlaybackSheetSwift';
import { readerSwiftUI } from '../../src/ui/swift/readerLook';

/** SwiftUI on iOS (Reader spec §4); the React Native sheet everywhere else. */
export default function PlaybackRoute() {
  return readerSwiftUI() ? <PlaybackSheetSwift /> : <PlaybackSheet />;
}
