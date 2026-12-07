import { useChapters } from '../../api/queries';
import type { DailyPortionState } from '../../api/types';
import { useReaderPosition } from '../../state/readerPosition';
import { portionCard, startKey } from '../river/portionCard';
import { copy } from '../../copy';
import { nextUpSurah } from './todayText';

/** The "Next up" row under a finished portion; both renderers draw from this. */
export interface NextUp {
  /** "Next up, Al-Baqarah". */
  subtitle: string;
  /** "Continue from ayah 78". */
  title: string;
  path: string;
}

/**
 * Where reading carries on once today's portion is read: the surah and ayah the reader will open
 * at. Null while the portion is still open (the hero already says where it runs), and whenever
 * the place is not known.
 */
export function useNextUp(state: DailyPortionState | undefined): NextUp | null {
  const chapters = useChapters().data ?? [];
  const lastReaderPath = useReaderPosition((s) => s.lastReaderPath);
  const card = state ? portionCard(state, chapters, lastReaderPath) : null;
  if (card?.kind !== 'done') return null;
  const key = startKey(card.path);
  if (!key) return null;
  const [chapter, ayah] = key.split(':').map(Number);
  const surah = chapters.find((c) => c.id === chapter)?.nameSimple;
  if (!surah) return null;
  return { subtitle: nextUpSurah(surah), title: copy.continueFromVerse(ayah), path: card.path };
}
