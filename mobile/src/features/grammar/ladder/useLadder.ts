import { useMemo, useState } from 'react';
import { levelOf } from '../route';
import { useClimbs, useDone, useRouteLearnerId } from '../routeStore';
import { dueRungs } from '../steady';
import { todayPlan } from './today';

/** The Learner's place on the ladder as the screen opened: rungs climbed, rungs due, what is next. */
export function useLadder() {
  const learnerId = useRouteLearnerId();
  const done = useDone(learnerId);
  const climbs = useClimbs(learnerId);
  const [now] = useState(() => Date.now());
  const due = useMemo(() => dueRungs(climbs, now), [climbs, now]);
  return { learnerId, done, due, plan: todayPlan(done, due), level: levelOf(done) };
}
