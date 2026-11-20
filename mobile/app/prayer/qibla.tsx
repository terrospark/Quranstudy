import { Redirect } from 'expo-router';
import { flags } from '../../src/config/flags';
import { QiblaScreen } from '../../src/features/prayer/QiblaScreen';

export default function QiblaRoute() {
  if (!flags.prayer) return <Redirect href="/(tabs)/today" />;
  return <QiblaScreen />;
}
