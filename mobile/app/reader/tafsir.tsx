import { useLocalSearchParams } from 'expo-router';
import { isTafsirLevel } from '../../src/api/tafsir';
import { TafsirSheet } from '../../src/features/tafsir/TafsirSheet';

/** /reader/tafsir?key=2:3&level=moderate — the tafsir sheet, Simple unless a depth is given. */
export default function TafsirRoute() {
  const { key = '', level } = useLocalSearchParams<{ key?: string; level?: string }>();
  return <TafsirSheet key={key} verseKey={key} level={isTafsirLevel(level) ? level : 'simple'} />;
}
