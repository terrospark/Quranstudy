import { useLocalSearchParams } from 'expo-router';
import { SurahInfoSheet } from '../../src/features/reader/SurahInfoSheet';

export default function SurahInfoRoute() {
  const { chapter = '0' } = useLocalSearchParams<{ chapter?: string }>();
  return <SurahInfoSheet chapterId={Number(chapter) || 0} />;
}
