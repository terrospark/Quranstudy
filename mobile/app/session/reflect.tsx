import { Redirect } from 'expo-router';
import { flags } from '../../src/config/flags';
import { ReflectStep } from '../../src/features/session/ReflectStep';

export default function Route() {
  if (!flags.reflections) return <Redirect href="/(tabs)/today" />;
  return <ReflectStep />;
}
