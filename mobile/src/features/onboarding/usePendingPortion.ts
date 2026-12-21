import { useEffect } from 'react';
import { useSetDailyPortion } from '../../api/family';
import { useActiveLearnerId, useDailyPortion } from '../../api/queries';
import { dayInput } from './dayChoice';
import { usePortionChoice } from './portionChoice';

/**
 * The day picked in the welcome is saved to the active learner, once, unless that learner
 * already has Daily Portion settings: the account's own settings win and the pending day is dropped.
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
      dayInput(pending, Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC'),
      { onSuccess: () => usePortionChoice.getState().setPending(null) },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, learnerId, loaded, hasOwn]);
}
