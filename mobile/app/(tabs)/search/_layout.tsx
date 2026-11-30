import { Stack } from 'expo-router';
import { useJariya } from '../../../src/theme/theme';

/** The Search tab's own stack: a large system title with a search field under it. */
export default function SearchLayout() {
  const j = useJariya();
  return (
    <Stack
      screenOptions={{
        headerLargeTitle: true,
        headerTransparent: true,
        headerBlurEffect: 'regular',
        headerTintColor: j.ink,
        headerLargeTitleStyle: { fontWeight: '700', color: j.ink },
        headerTitleStyle: { fontWeight: '600', color: j.ink },
        contentStyle: { backgroundColor: j.bg },
      }}
    />
  );
}
