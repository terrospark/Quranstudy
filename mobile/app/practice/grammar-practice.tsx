import { useLocalSearchParams } from 'expo-router';
import { RoutePracticeScreen } from '../../src/features/grammar/RoutePractice';

/** Practice drills for one lesson of the Madinah Route (ADR 0014). */
export default function GrammarPracticePage() {
  const { wp } = useLocalSearchParams<{ wp?: string }>();
  return <RoutePracticeScreen waypointId={typeof wp === 'string' ? wp : ''} />;
}
