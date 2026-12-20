import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { dueKey, listKey, summaryKey } from '../../api/hifz';
import { useDailyPortion, useMarkDone } from '../../api/queries';
import { copy } from '../../copy';
import { router } from '../../navigation/router';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { memorizeRun, memorizeRunPath } from '../portion/memorizeRun';
import { pageTickKeys, sliceFor } from '../portion/ways';
import type { MethodId } from './methods';

/**
 * Counts a finished Daily Portion run: sends the run's ayat as memorize ticks, once.
 * Mount it from the summary on. "Once" holds because
 *  - the ref below lets the effect send a single time per mounted session (a session is keyed per
 *    run, so re-renders, a back-and-forth between summary and done, or a refetch cannot repeat it);
 *  - only ayat still unticked in the cached slice are sent, and the optimistic tick marks them done
 *    at once, so a second visit to the same run (or a run another phone already counted) sends nothing;
 *  - the server adds only ayat not yet in the slice's done set.
 * It waits for the Learner's daily portion to be in the cache rather than guessing.
 */
export function DailyRunTicker({ learnerId, keys }: { learnerId: string; keys: string[] }) {
  const qc = useQueryClient();
  const state = useDailyPortion(learnerId).data;
  const { mutateAsync } = useMarkDone(learnerId);
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current || !state) return;
    sent.current = true;
    const fresh = pageTickKeys(sliceFor(state, 'memorize'), keys);
    if (fresh.length === 0) return;
    // The server moves these ayat to "learning"; refresh the lists so "mark memorized" can see them.
    const refresh = () => {
      void qc.invalidateQueries({ queryKey: listKey(learnerId) });
      void qc.invalidateQueries({ queryKey: summaryKey(learnerId) });
      void qc.invalidateQueries({ queryKey: dueKey(learnerId) });
    };
    mutateAsync({ verseKeys: fresh, way: 'memorize' }).then(refresh, () => undefined);
  }, [state, keys, learnerId, mutateAsync, qc]);
  return null;
}

/** "Next ayat": starts the next run of today's memorize slice, when there is one. */
export function DailyNextRun({
  learnerId,
  method,
  currentKey,
  disabled,
}: {
  learnerId: string;
  method: MethodId;
  /** First ayah of the run just finished: until its ticks land, the slice would offer it again. */
  currentKey: string;
  disabled?: boolean;
}) {
  const state = useDailyPortion(learnerId).data;
  const run = memorizeRun(state, method);
  if (!run || run.keys[0] === currentKey) return null;
  return (
    <ActionButton
      label={copy.memorizeNextAyat}
      variant="tinted"
      disabled={disabled}
      onPress={() => router.replace(memorizeRunPath(run, method) as never)}
    />
  );
}
