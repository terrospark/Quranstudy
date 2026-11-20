import { Stack } from 'expo-router';
import { OfflineMushafSheet } from '../src/features/reader/OfflineMushafSheet';
import { useJariya } from '../src/theme/theme';

/**
 * Route for the Offline Mushaf font pack downloader.
 * Reached from Reader settings and Mushaf overlay.
 */
export default function OfflineMushafRoute() {
  const j = useJariya();
  return (
    <>
      <Stack.Screen
        options={{
          title: 'Offline Mushaf',
          presentation: 'formSheet',
          headerStyle: { backgroundColor: j.card },
          headerTintColor: j.ink,
        }}
      />
      <OfflineMushafSheet />
    </>
  );
}
