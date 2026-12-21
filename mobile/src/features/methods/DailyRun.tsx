import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Text } from 'react-native';
import { dueKey, listKey, summaryKey } from '../../api/hifz';
import { ApiError } from '../../api/errors';
import { useDailyPortion, useMarkDone } from '../../api/queries';
import type { DailyPortionState } from '../../api/types';
import { copy } from '../../copy';
import { router } from '../../navigation/router';
import { useJariya } from '../../theme/theme';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { memorizeRun, memorizeRunPath } from '../portion/memorizeRun';
import { memorizeCreditKeys, sliceFor } from '../portion/ways';
import type { MethodId } from './methods';

/**
 * Counts a finished memorize run toward today's Daily Portion: sends the run's ayat as memorize
 * ticks, once, for every session (a weekday plan, a free pick, a Daily Portion run alike).
 * Mount it from the summary on. It sends only when
 *  - `ready` is true (the test is saved: a run that was left unfinished never counts), and
 *  - today's Daily Portion is in the cache (it waits for it rather than guessing), and
 *  - some of the run is still unticked inside today's memorize slice (`memorizeCreditKeys`).
 * A run with nothing to credit sends nothing and shows nothing.
 * "Once" holds because
 *  - the ref below lets the effect decide a single time per mounted session, so re-renders, a
 *    back-and-forth between summary and done, a saved status that flips, or a refetch cannot repeat it;
 *  - only ayat still unticked in the cached slice are sent, and the optimistic tick marks them done
 *    at once, so a second visit to the same run (or a run another phone already counted) sends nothing;
 *  - the server adds only ayat not yet in the slice's done set.
 * A 4xx refusal (the server's slice differs from the cached one) is not swallowed: the Daily Portion
 * is refetched and the Learner is told, in plain words, that these ayat did not count. Offline and
 * server errors go through the outbox and never reach here as refusals.
 */
export function DailyRunTicker({ learnerId, keys, ready }: { learnerId: string; keys: string[]; ready: boolean }) {
  const qc = useQueryClient();
  const state = useDailyPortion(learnerId).data;
  const { mutateAsync } = useMarkDone(learnerId);
  const sent = useRef(false);
  const j = useJariya();
  const [refusal, setRefusal] = useState<'outside' | 'failed' | null>(null);
  useEffect(() => {
    if (sent.current || !ready || !state) return;
    sent.current = true;
    const fresh = memorizeCreditKeys(sliceFor(state, 'memorize'), keys);
    if (fresh.length === 0) return;
    // The server moves these ayat to "learning"; refresh the lists so "mark memorized" can see them.
    const refresh = () => {
      void qc.invalidateQueries({ queryKey: listKey(learnerId) });
      void qc.invalidateQueries({ queryKey: summaryKey(learnerId) });
      void qc.invalidateQueries({ queryKey: dueKey(learnerId) });
    };
    const refused = async (err: unknown) => {
      if (!(err instanceof ApiError) || err.status < 400 || err.status >= 500) return;
      const key = ['daily-portion', learnerId];
      // Say something at once; the refetch below may be slow or fail, and sharpens the wording.
      setRefusal('failed');
      await qc.refetchQueries({ queryKey: key }).catch(() => undefined);
      const now = qc.getQueryData<DailyPortionState>(key);
      const inSlice = new Set((now ? sliceFor(now, 'memorize') : null)?.keys ?? []);
      setRefusal(now && !keys.some((k) => inSlice.has(k)) ? 'outside' : 'failed');
    };
    mutateAsync({ verseKeys: fresh, way: 'memorize' }).then(refresh, refused);
  }, [state, ready, keys, learnerId, mutateAsync, qc]);
  if (!refusal) return null;
  return (
    <Text accessibilityLiveRegion="polite" style={{ color: j.ink, textAlign: 'center', paddingHorizontal: 24, paddingVertical: 8 }}>
      {refusal === 'outside' ? copy.memorizeRunOutsidePortion : copy.memorizeRunNotCounted}
    </Text>
  );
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
