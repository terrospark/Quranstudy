import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';

const fonts = {
  'Sora-SemiBold': require('../assets/fonts/Sora-SemiBold.ttf'),
  'Inter-Regular': require('../assets/fonts/Inter-Regular.ttf'),
  'Inter-Medium': require('../assets/fonts/Inter-Medium.ttf'),
  'Inter-SemiBold': require('../assets/fonts/Inter-SemiBold.ttf'),
  AmiriQuran: require('../assets/fonts/AmiriQuran-Regular.ttf'),
  'NotoKufiArabic-Regular': require('../assets/fonts/NotoKufiArabic-Regular.ttf'),
  'NotoKufiArabic-SemiBold': require('../assets/fonts/NotoKufiArabic-SemiBold.ttf'),
};

export default function RootLayout() {
  const [loaded, error] = useFonts(fonts);
  if (!loaded && !error) return null;
  return <Stack screenOptions={{ headerShown: false }} />;
}
