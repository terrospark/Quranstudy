import { localDate } from '../../api/dates';
import { useLemma, useWordRoot } from '../../api/roots';
import { useVocabWords } from '../../api/vocab';
import { pickHeroWord } from './heroWord';

/** The word Words home leads with, plus its root letters once they load. */
export interface HeroWord {
  lemma: string;
  gloss: string;
  /** Root letters without vowels, or null for a word without a root (or while it loads). */
  root: string | null;
}

/** Picks the hero word from the first page of learning and new words, then looks up its root. */
export function useHeroWord(learnerId: string | null): HeroWord | null {
  const learning = useVocabWords(learnerId, { state: 'learning' });
  const fresh = useVocabWords(learnerId, { state: 'new' });
  const words = [...(learning.data?.pages[0]?.words ?? []), ...(fresh.data?.pages[0]?.words ?? [])];
  const hero = pickHeroWord(words, localDate());
  const lemma = useLemma(hero?.lemma ?? '');
  const root = useWordRoot(lemma.data?.occurrences[0]?.location ?? '');
  if (!hero) return null;
  return { lemma: hero.lemma, gloss: hero.gloss, root: root.data?.root?.letters ?? null };
}
