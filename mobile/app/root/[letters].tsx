import { Redirect, useLocalSearchParams } from 'expo-router';
import { flags } from '../../src/config/flags';
import { RootScreen } from '../../src/features/roots/RootScreen';

/** The route param may arrive URI-encoded; a stray `%` must not crash the page. */
function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export default function RootRoute() {
  const { letters = '' } = useLocalSearchParams<{ letters?: string }>();
  if (!flags.roots) return <Redirect href="/(tabs)/today" />;
  return <RootScreen letters={decode(letters)} />;
}
