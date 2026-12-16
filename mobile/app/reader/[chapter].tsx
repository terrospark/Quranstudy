import { Stack, useLocalSearchParams } from 'expo-router';
import { router } from '../../src/navigation/router';
import { useEffect } from 'react';
import { ReaderScreen } from '../../src/features/reader/ReaderScreen';
import { readerSurface, useReaderSettings } from '../../src/features/reader/readerSettings';
import { readerSwipeBack } from '../../src/features/reader/swipeBack';

const isSurah = (n: number) => Number.isInteger(n) && n >= 1 && n <= 114;

export default function Reader() {
  const { chapter, verse, page, print } = useLocalSearchParams<{ chapter: string; verse?: string; page?: string; print?: string }>();
  const surface = useReaderSettings(readerSurface);
  const number = Number(chapter);
  const valid = isSurah(number);
  useEffect(() => {
    if (!valid) router.replace('/read');
  }, [valid]);
  if (!valid) return null;
  const initialVerse = verse ? Number(verse) : undefined;
  const initialPage = page ? Number(page) : undefined;
  return (
    <>
      <Stack.Screen options={{ gestureEnabled: readerSwipeBack(surface) }} />
      <ReaderScreen key={chapter} chapter={number} initialVerse={initialVerse} initialPage={initialPage} initialPrint={print === 'indopak16' ? 'indopak16' : undefined} />
    </>
  );
}
