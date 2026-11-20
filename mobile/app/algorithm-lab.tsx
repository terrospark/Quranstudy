import { Redirect } from 'expo-router';
import { flags } from '../src/config/flags';
import { AlgorithmLab } from '../src/screens/journey/AlgorithmLab';

/** Dev-only QHVLE algorithm test harness (route itself is __DEV__-gated in app/_layout.tsx). */
export default function AlgorithmLabRoute() {
  if (!flags.algorithmLab) return <Redirect href="/(tabs)/today" />;
  return <AlgorithmLab />;
}
