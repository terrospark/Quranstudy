import { QueryClient, QueryClientProvider, focusManager } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Redirect, Stack, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { AppState, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSession } from '../src/state/session';
import { ThemeStatusBar, useJariya } from '../src/theme/theme';

const fonts = {
  'Sora-SemiBold': require('../assets/fonts/Sora-SemiBold.ttf'),
  'Inter-Regular': require('../assets/fonts/Inter-Regular.ttf'),
  'Inter-Medium': require('../assets/fonts/Inter-Medium.ttf'),
  'Inter-SemiBold': require('../assets/fonts/Inter-SemiBold.ttf'),
  AmiriQuran: require('../assets/fonts/AmiriQuran-Regular.ttf'),
  'NotoKufiArabic-Regular': require('../assets/fonts/NotoKufiArabic-Regular.ttf'),
  'NotoKufiArabic-SemiBold': require('../assets/fonts/NotoKufiArabic-SemiBold.ttf'),
};

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 2 } } });

function useAppStateFocus() {
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => focusManager.setFocused(s === 'active'));
    return () => sub.remove();
  }, []);
}

function Gate() {
  const j = useJariya();
  const { session, loading } = useSession();
  const segments = useSegments();
  if (loading) return <View style={{ flex: 1, backgroundColor: j.bg }} />;
  const onSignIn = (segments as string[])[0] === 'sign-in';
  return (
    <View style={{ flex: 1, backgroundColor: j.bg }}>
      <Stack
        screenOptions={{
          headerShown: false,
          presentation: 'card',
          animation: 'default',
          contentStyle: { backgroundColor: j.bg },
        }}
      />
      {!session && !onSignIn && <Redirect href="/sign-in" />}
      {session && onSignIn && <Redirect href="/today" />}
    </View>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts(fonts);
  useAppStateFocus();
  if (!loaded && !error) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <ThemeStatusBar />
        <Gate />
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
