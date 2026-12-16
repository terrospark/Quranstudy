import { router } from '../../navigation/router';
import { localDate } from '../../api/queries';
import { useRootOfTheDay } from '../../api/roots';
import { copy } from '../../copy';
import { useReaderPosition } from '../../state/readerPosition';

/** The surah of the saved reading place, or null when there is none. */
export function chapterOfPath(path: string | null): number | null {
  const m = /^\/reader\/(\d{1,3})(?:\D|$)/.exec(path ?? '');
  return m ? Number(m[1]) : null;
}

export type RootOfTheDayCardState =
  | { status: 'hidden' }
  | { status: 'loading' }
  | { status: 'ready'; letters: string; meaning: string; words: string; a11yLabel: string; open: () => void };

/**
 * One root a day, picked by the server from the surah being read. The card is a teaser, so any
 * failure (or roots not being imported yet) simply hides it. Shared by both Today screens.
 */
export function useRootOfTheDayCard(): RootOfTheDayCardState {
  const chapter = chapterOfPath(useReaderPosition((s) => s.lastReaderPath));
  const { data, error, isPending } = useRootOfTheDay(chapter, localDate());
  if (error) return { status: 'hidden' };
  if (isPending || !data) return { status: 'loading' };
  if (data.letters === '') return { status: 'hidden' };
  const letters = data.letters.split('').join(' ');
  const meaning = data.meaning.join(' · ');
  const words = data.words
    .map((w) => w.gloss)
    .filter((g): g is string => !!g)
    .join(' · ');
  return {
    status: 'ready',
    letters,
    meaning,
    words,
    a11yLabel: `${copy.rootOfTheDay}: ${letters}${meaning ? `, ${meaning}` : ''}`,
    open: () => router.push(`/root/${encodeURIComponent(data.letters)}`),
  };
}
