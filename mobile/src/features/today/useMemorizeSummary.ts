import { useActiveLearnerId, useHifzSummary, useJuzs, useMe } from '../../api/queries';
import { busiestJuz, juzAyahCount } from './MemorizeCard';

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
