import { useLocalSearchParams } from 'expo-router';
import { GrammarVisitScreen } from '../../src/features/grammar/GrammarVisitScreen';

/** One Look closer Stop (`?id=`), React Native on every platform (ADR 0012). */
export default function GrammarVisitRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <GrammarVisitScreen stopId={id ?? ''} />;
}
