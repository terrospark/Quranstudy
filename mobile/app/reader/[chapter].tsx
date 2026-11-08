import { useLocalSearchParams } from 'expo-router';
import { ReaderScreen } from '../../src/features/reader/ReaderScreen';

export default function Reader() {
  const { chapter, verse } = useLocalSearchParams<{ chapter: string; verse?: string }>();
  const initialVerse = verse ? Number(verse) : undefined;
  return <ReaderScreen key={chapter} chapter={Number(chapter)} initialVerse={initialVerse} />;
}
