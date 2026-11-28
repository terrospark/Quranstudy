import type { VocabWord } from '../../api/vocab';

/**
 * The word Words home leads with: the learning word that has waited longest for review,
 * else the most frequent word not yet learned. Null when there is nothing to show.
 * `today` is an ISO date (YYYY-MM-DD); a word is due when its dueOn is today or earlier.
 */
export function pickHeroWord(words: readonly VocabWord[], today: string): VocabWord | null {
  const due = words
    .filter((w) => w.state === 'learning' && w.dueOn !== null && w.dueOn <= today)
    .sort((a, b) => (a.dueOn! < b.dueOn! ? -1 : a.dueOn! > b.dueOn! ? 1 : b.occurrences - a.occurrences));
  if (due.length > 0) return due[0];
  const fresh = words.filter((w) => w.state === 'new').sort((a, b) => b.occurrences - a.occurrences);
  return fresh[0] ?? null;
}

/** Root letters spaced for display, e.g. "كتب" → "ك ت ب". Non-letters are dropped. */
export function spacedRoot(letters: string): string {
  return Array.from(letters.replace(/[\sً-ٰٟ]/g, '')).join(' ');
}
