import type { Verse } from '../../api/types';
import { joined } from '../teacher/MushafAyah';
import { localDate } from '../../api/dates';
import { useChapters, usePrefetchReflections, useReflection, useReflectionVerses } from '../../api/queries';
import { rangeOf } from '../../api/reflectionOfDay';
import { copy } from '../../copy';
import { translationForDisplay } from '../reader/VerseTile';
import { useReaderSettings } from '../reader/readerSettings';

export type ReflectionText =
  /** Not on the phone yet: Today leaves the card out (it never shows a loading state). */
  | { status: 'hidden' }
  /** No reflection today (a malformed range, or no ayahs in it): nothing will come. */
  | { status: 'empty' }
  | { status: 'error'; error: Error; retry: () => void }
  | { status: 'ready'; arabic: string; /** The same ayat with their words, to draw as one passage. */ passage: Verse; translation: string; credit: string };

/**
 * The day's few ayahs (one surah) with their translation and reference. The reference is worked
 * out on the phone (see reflectionOn), only those ayahs are fetched, and the next days' are
 * fetched ahead so a new day opens with its reflection already here.
 */
export function useReflectionText(): ReflectionText {
  const reflection = useReflection();
  const translationId = useReaderSettings((s) => s.translationId);
  const range = rangeOf(reflection.data);
  const verses = useReflectionVerses(range, translationId);
  const chapters = useChapters().data ?? [];
  // The next days' ayahs, once today's own are here.
  usePrefetchReflections(localDate(), translationId, !!verses.data && !verses.isPlaceholderData);

  const picked = verses.data ?? [];
  if (picked.length === 0) {
    if (reflection.data && !range.chapter) return { status: 'empty' };
    // A failure shows only when there is nothing else to show.
    if (verses.error) return { status: 'error', error: verses.error, retry: () => void verses.refetch() };
    if (verses.data && !verses.isPlaceholderData) return { status: 'empty' };
    return { status: 'hidden' };
  }

  const { chapter, first, last } = range;
  const arabic = picked.map((v) => v.textUthmani).join(' ');
  const translation = picked
    .map((v) => translationForDisplay(v.translations[0]?.text ?? '').trim())
    .filter((t) => t.length > 0)
    .join(' ');
  const name = chapters.find((c) => c.id === chapter)?.nameSimple ?? copy.surahNumber(chapter);
  const reference = first === last ? `${name} ${chapter}:${first}` : `${name} ${chapter}:${first}–${last}`;
  return { status: 'ready', arabic, passage: joined(picked)!, translation, credit: reference };
}
