import { OfflineMushafSheet } from '../src/features/reader/OfflineMushafSheet';
import { NativeOnly } from '../src/platform/NativeOnly';

/**
 * Route for the Offline Mushaf font pack downloader.
 * Reached from Reader settings and Mushaf style picker.
 */
function OfflineMushafRoute() {
  return <OfflineMushafSheet />;
}

/** Browser build: the "this is in the Jariya app" card (src/platform/webPolicy). Phones: the screen. */
export default function OfflineMushafGate() {
  return (
    <NativeOnly feature="offlineMushaf">
      <OfflineMushafRoute />
    </NativeOnly>
  );
}
