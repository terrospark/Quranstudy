import { useEffect } from 'react';
import { useSetDailyPortion } from '../../api/family';
import { useActiveLearnerId, useDailyPortion } from '../../api/queries';
import { usePortionChoice } from './portionChoice';

/**
 * The daily portion picked in the welcome before there was a learner is saved to the first
 * learner the phone has, once, unless that learner already has a portion of their own.
 */
export function usePendingPortion() {
  const learnerId = useActiveLearnerId();
  const pending = usePortionChoice((s) => s.pending);
  const current = useDailyPortion(pending ? learnerId : null);
  const save = useSetDailyPortion(learnerId);
  const loaded = current.isSuccess;
  const hasOwn = !!current.data?.settings;

  useEffect(() => {
    if (!pending || !learnerId || !loaded || save.isPending) return;
    if (hasOwn) {
      usePortionChoice.getState().setPending(null);
      return;
    }
    save.mutate(
      { unit: pending.unit, amount: pending.amount, reminderTime: null, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC' },
      { onSuccess: () => usePortionChoice.getState().setPending(null) },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, learnerId, loaded, hasOwn]);
}
