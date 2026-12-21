import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useSetDailyPortion } from '../../api/family';
import { useActiveLearnerId, useDailyPortion } from '../../api/queries';
import { dayInput } from './dayChoice';
import { usePortionChoice } from './portionChoice';

/** A failed save is tried again after these waits (ms), then left for the next mount or the next time the app comes to the front. */
export const PENDING_RETRY_MS = [4_000, 15_000, 60_000];

/**
 * The day picked in the welcome is saved to the active learner, once, unless that learner
 * already has Daily Portion settings: the account's own settings win and the pending day is dropped.
 * A save that fails is kept pending and tried again: a few times after a wait, whenever the app comes
 * back to the front, and on the next mount. It is never sent twice at once, and a save that worked
 * clears the pending day.
 */
export function usePendingPortion() {
  const learnerId = useActiveLearnerId();
  const pending = usePortionChoice((s) => s.pending);
  const current = useDailyPortion(pending ? learnerId : null);
  const save = useSetDailyPortion(learnerId);
  const loaded = current.isSuccess;
  const hasOwn = !!current.data?.settings;
  // Bumped to run the effect again after a failure or when the app returns to the front.
  const [again, setAgain] = useState(0);
  const inFlight = useRef(false);
  const failures = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!pending || !learnerId || !loaded || save.isPending || inFlight.current) return;
    if (hasOwn) {
      usePortionChoice.getState().setPending(null);
      return;
    }
    inFlight.current = true;
    save.mutate(dayInput(pending, Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC'), {
      onSuccess: () => {
        inFlight.current = false;
        failures.current = 0;
        usePortionChoice.getState().setPending(null);
      },
      onError: () => {
        inFlight.current = false;
        const wait = PENDING_RETRY_MS[failures.current];
        failures.current += 1;
        if (wait !== undefined) timer.current = setTimeout(() => setAgain((n) => n + 1), wait);
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, learnerId, loaded, hasOwn, again]);

  useEffect(() => {
    if (!pending) return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' && !inFlight.current) setAgain((n) => n + 1);
    });
    return () => sub.remove();
  }, [pending]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
}
