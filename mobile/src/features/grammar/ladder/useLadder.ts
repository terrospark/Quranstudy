import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { levelOf } from '../route';
import { useAdoptGuest, useClimbs, useDone, useRouteLearnerId } from '../routeStore';
import { dueRungs } from '../steady';
import { todayPlan } from './today';

/**
 * The Learner's place on the ladder: rungs climbed, rungs due, what is next. The Learn tab stays
 * mounted for days, so the time is read again whenever the app comes back to the front; otherwise
 * a rung climbed on Monday would never fall due while the app stayed in memory.
 */
export function useLadder() {
  useAdoptGuest();
  const learnerId = useRouteLearnerId();
  const done = useDone(learnerId);
  const climbs = useClimbs(learnerId);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setNow(Date.now());
    });
    return () => sub.remove();
  }, []);
  const due = useMemo(() => dueRungs(climbs, now), [climbs, now]);
  const dueAll = useMemo(() => dueRungs(climbs, now, Number.POSITIVE_INFINITY), [climbs, now]);
  return { learnerId, done, due, dueAll, plan: todayPlan(done, due), level: levelOf(done) };
}
