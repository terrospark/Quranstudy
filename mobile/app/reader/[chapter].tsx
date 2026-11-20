import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { ReaderScreen } from '../../src/features/reader/ReaderScreen';

const isSurah = (n: number) => Number.isInteger(n) && n >= 1 && n <= 114;

export default function Reader() {
  const { chapter, verse, page } = useLocalSearchParams<{ chapter: string; verse?: string; page?: string }>();
  const number = Number(chapter);
  const valid = isSurah(number);
  useEffect(() => {
    if (!valid) router.replace('/read');
  }, [valid]);
  if (!valid) return null;
  const initialVerse = verse ? Number(verse) : undefined;
  const initialPage = page ? Number(page) : undefined;
  return <ReaderScreen key={chapter} chapter={number} initialVerse={initialVerse} initialPage={initialPage} />;
}
