import type { VocabWord } from '../../../api/vocab';
import { pickHeroWord, spacedRoot } from '../heroWord';

const w = (lemma: string, state: VocabWord['state'], dueOn: string | null, occurrences = 1): VocabWord => ({
  lemma, gloss: lemma, pos: 'N', state, streak: 0, dueOn, example: '', occurrences,
});

describe('pickHeroWord', () => {
  it('leads with the learning word overdue longest', () => {
    const words = [w('a', 'learning', '2026-11-27'), w('b', 'learning', '2026-11-20'), w('c', 'learning', '2026-12-01')];
    expect(pickHeroWord(words, '2026-11-28')?.lemma).toBe('b');
  });

  it('breaks a tie on the due date by frequency', () => {
    const words = [w('a', 'learning', '2026-11-28', 3), w('b', 'learning', '2026-11-28', 90)];
    expect(pickHeroWord(words, '2026-11-28')?.lemma).toBe('b');
  });

  it('falls back to the most frequent new word when nothing is due', () => {
    const words = [w('a', 'learning', '2026-12-05'), w('b', 'new', null, 4), w('c', 'new', null, 40), w('d', 'mastered', null, 99)];
    expect(pickHeroWord(words, '2026-11-28')?.lemma).toBe('c');
  });

  it('is null when every word is mastered or the list is empty', () => {
    expect(pickHeroWord([w('a', 'mastered', null)], '2026-11-28')).toBeNull();
    expect(pickHeroWord([], '2026-11-28')).toBeNull();
  });
});

describe('spacedRoot', () => {
  it('spaces the letters and drops vowel marks', () => {
    expect(spacedRoot('كتب')).toBe('ك ت ب');
    expect(spacedRoot('كَتَبَ')).toBe('ك ت ب');
  });
});
