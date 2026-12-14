import { Stack } from 'expo-router';
import { Platform } from 'react-native';
import { useJariya } from '../../../src/theme/theme';

/** The Search tab's own stack: a large system title with a search field under it. */
export default function SearchLayout() {
  const j = useJariya();
  return (
    <Stack
      screenOptions={{
        headerLargeTitle: true,
        // Only iOS insets the content under a see-through header; elsewhere the title would sit on top of it.
        headerTransparent: Platform.OS === 'ios',
        headerBlurEffect: Platform.OS === 'ios' ? 'regular' : undefined,
        headerStyle: Platform.OS === 'ios' ? undefined : { backgroundColor: j.bg },
        headerShadowVisible: false,
        headerTintColor: j.ink,
        headerLargeTitleStyle: { fontWeight: '700', color: j.ink },
        headerTitleStyle: { fontWeight: '600', color: j.ink },
        contentStyle: { backgroundColor: j.bg },
      }}
    />
  );
}
