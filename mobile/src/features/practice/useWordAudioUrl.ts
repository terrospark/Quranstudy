import { useVerses } from '../../api/queries';
import { chapterOf } from '../reader/useVerse';

/** The word's recitation, by its location ("2:255:3"); undefined while loading, null if not found. */
export function useWordAudioUrl(location: string | null): string | null | undefined {
  const chapter = location ? chapterOf(location) : 0;
  const { data } = useVerses(chapter);
  if (!location || chapter === 0) return null;
  if (!data) return undefined;
  for (const verse of data) {
    const word = verse.words.find((w) => w.location === location);
    if (word) return word.audioUrl;
  }
  return null;
}
