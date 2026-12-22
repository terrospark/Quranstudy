import { useLocalSearchParams } from 'expo-router';
import { RouteChapterScreen } from '../../src/features/grammar/RouteChapter';

/** One chapter of the Arabic Ladder (`?wp=`), ADR 0015. */
export default function GrammarChapterPage() {
  const { wp } = useLocalSearchParams<{ wp?: string }>();
  const id = typeof wp === 'string' ? wp : '';
  // Keyed by the rung, so going on to the next one starts it afresh.
  return <RouteChapterScreen key={id} waypointId={id} />;
}
