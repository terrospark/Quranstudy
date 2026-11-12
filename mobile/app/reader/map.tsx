import { MapSheet } from '../../src/features/reader/MapSheet';
import { MapSheetSwift } from '../../src/features/reader/swift/MapSheetSwift';
import { swiftUIScreens } from '../../src/ui/swift/available';

/** SwiftUI on iOS (Reader spec §4); the React Native sheet everywhere else. */
export default function MapRoute() {
  return swiftUIScreens() ? <MapSheetSwift /> : <MapSheet />;
}
