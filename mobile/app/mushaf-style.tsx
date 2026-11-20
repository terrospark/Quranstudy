import { Stack } from 'expo-router';
import { MushafStylePicker } from '../src/features/reader/MushafStylePicker';
import { useJariya } from '../src/theme/theme';

/** The Mushaf style picker ('Choose Mushaf'), reached from reader settings and the Mushaf overlay. */
export default function MushafStyleRoute() {
  const j = useJariya();
  return (
    <>
      <Stack.Screen
        options={{
          title: 'Mushaf',
          presentation: 'formSheet',
          headerStyle: { backgroundColor: j.card },
          headerTintColor: j.ink,
        }}
      />
      <MushafStylePicker />
    </>
  );
}
