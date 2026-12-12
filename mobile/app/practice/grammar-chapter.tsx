import { useLocalSearchParams } from 'expo-router';
import { RouteChapterScreen } from '../../src/features/grammar/RouteChapter';

/** One chapter of the Madinah Route (`?wp=`), ADR 0015. */
export default function GrammarChapterPage() {
  const { wp } = useLocalSearchParams<{ wp?: string }>();
  return <RouteChapterScreen waypointId={typeof wp === 'string' ? wp : ''} />;
}
