import { useActiveLearnerId, useHifzSummary, useJuzs, useMe } from '../../api/queries';
import type { HifzSummary, Juz } from '../../api/types';

const DEFAULT_JUZ = 30;

/** The summary does not say which juz was touched last: use the busiest one, or juz 30. */
export function busiestJuz(summary: HifzSummary): number {
  let juz = DEFAULT_JUZ;
  let best = 0;
  for (const p of Object.values(summary.juzs)) {
    const n = p.memorized + p.learning;
    if (n > best) {
      best = n;
      juz = p.key;
    }
  }
  return juz;
}

/** Ayahs in a juz, from its "first-last" ranges per chapter. */
export function juzAyahCount(juz: Juz): number {
  return Object.values(juz.verseMapping).reduce((sum, range) => {
    const [a, b] = range.split('-').map(Number);
    return Number.isInteger(a) && Number.isInteger(b) && b >= a ? sum + b - a + 1 : sum;
  }, 0);
}

export type MemorizeSummaryState =
  | { status: 'hidden' }
  | { status: 'loading' }
  | { status: 'error'; error: Error; retry: () => void }
  | { status: 'ready'; juz: number; memorized: number; total: number };

/** How much of the busiest juz is memorized; shared by both Today screens. */
export function useMemorizeSummary(): MemorizeSummaryState {
  const me = useMe();
  const learnerId = useActiveLearnerId();
  const summary = useHifzSummary(learnerId);
  const juzs = useJuzs();
  if (summary.error) return { status: 'error', error: summary.error, retry: () => void summary.refetch() };
  if (!summary.data) {
    // Without a learner the river explains what to do; nothing to load here.
    if (me.error || (me.data && !learnerId)) return { status: 'hidden' };
    return { status: 'loading' };
  }
  const juz = busiestJuz(summary.data);
  const found = juzs.data?.find((x) => x.number === juz);
  return { status: 'ready', juz, memorized: summary.data.juzs[juz]?.memorized ?? 0, total: found ? juzAyahCount(found) : 0 };
}
