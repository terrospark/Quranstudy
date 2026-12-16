import { router } from '../../navigation/router';
import { useEffect, useRef } from 'react';
import type { StepKind } from '../../state/dailySession';
import { useSessionBarVisible } from './SessionBar';

/**
 * A session screen opened with no session (a stale link, or a new day) goes back to Today. Only the
 * state at the moment of opening counts: finishing the step changes the store, and that must not
 * pull the person away from the screen the session just moved on to.
 */
export function useStepGuard(step: StepKind): void {
  const onStep = useRef(useSessionBarVisible(step));
  useEffect(() => {
    if (!onStep.current) router.dismissTo('/(tabs)/today');
  }, []);
}
