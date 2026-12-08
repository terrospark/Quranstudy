import { useChapters, useReflection, useVerses } from '../../api/queries';
import { copy } from '../../copy';
import { translationForDisplay } from '../reader/VerseTile';
import { useReaderSettings } from '../reader/readerSettings';

const split = (key: string): [number, number] => {
  const [c, v] = key.split(':').map(Number);
  return [Number.isInteger(c) && c > 0 ? c : 0, Number.isInteger(v) ? v : 0];
};

export type ReflectionText =
  | { status: 'loading' }
  /** A malformed range, or no verses in it: there is nothing to show. */
  | { status: 'empty' }
  | { status: 'error'; error: Error; retry: () => void }
  | { status: 'ready'; arabic: string; translation: string; credit: string };

/** The day's few ayahs (one surah) with their translation and reference. */
export function useReflectionText(): ReflectionText {
  const reflection = useReflection();
  const translationId = useReaderSettings((s) => s.translationId);
  const [chapter, first] = split(reflection.data?.from ?? '');
  const [, last] = split(reflection.data?.to ?? '');
  const verses = useVerses(chapter, translationId);
  const chapters = useChapters().data ?? [];

  const error = reflection.error ?? verses.error;
  if (error) {
    return {
      status: 'error',
      error,
      retry: () => void (reflection.error ? reflection.refetch() : verses.refetch()),
    };
  }
  if (reflection.data && chapter === 0) return { status: 'empty' };
  if (!reflection.data || !verses.data) return { status: 'loading' };

  const picked = verses.data.filter((v) => v.verseNumber >= first && v.verseNumber <= last);
  if (picked.length === 0) return { status: 'empty' };
  const arabic = picked.map((v) => v.textUthmani).join(' ');
  const translation = picked
    .map((v) => translationForDisplay(v.translations[0]?.text ?? '').trim())
    .filter((t) => t.length > 0)
    .join(' ');
  const translator = picked[0].translations[0]?.resourceName ?? '';
  const name = chapters.find((c) => c.id === chapter)?.nameSimple ?? copy.surahNumber(chapter);
  const reference = first === last ? `${name} ${chapter}:${first}` : `${name} ${chapter}:${first}–${last}`;
  return { status: 'ready', arabic, translation, credit: [reference, translator].filter((s) => s.length > 0).join(' · ') };
}
