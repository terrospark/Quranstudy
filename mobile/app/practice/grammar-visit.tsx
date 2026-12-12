import { useLocalSearchParams } from 'expo-router';
import { GrammarVisitScreen } from '../../src/features/grammar/GrammarVisitScreen';

/** One Look closer Stop (`?id=`, `&route=1` from the Madinah Route), React Native on every platform (ADR 0012). */
export default function GrammarVisitRoute() {
  const { id, route } = useLocalSearchParams<{ id?: string; route?: string }>();
  return <GrammarVisitScreen stopId={id ?? ''} onRoute={route === '1'} />;
}
