import { router } from '../../src/navigation/router';
import { useCallback, useEffect } from 'react';
import { useActiveLearnerId } from '../../src/api/queries';
import { copy } from '../../src/copy';
import { inMvp } from '../../src/features/mvp';
import { WeekdayPlanSetup } from '../../src/features/methods/WeekdayPlanSetup';
import { Loading } from '../../src/features/hifzTest/HifzTestSession';
import { useWeekdayPlan } from '../../src/features/methods/weekdayPlanStore';
import { SkyPage } from '../../src/features/orbits/SkyPage';
import { useHydrated } from '../../src/state/useHydrated';

/** Plan new ayat on chosen weekdays; saving or removing returns to Memorize. */
export default function MemorizePlanRoute() {
  const learnerId = useActiveLearnerId();
  const entry = useWeekdayPlan((s) => (learnerId ? s.byLearner[learnerId] : undefined));
  // The saved plan is read before the editor opens: saving an editor opened on the empty store would replace it.
  const hydrated = useHydrated(useWeekdayPlan);
  const allowed = inMvp('memorizationMethods') && !!learnerId;

  const exit = useCallback(() => (router.canGoBack() ? router.back() : router.replace('/memorize')), []);
  useEffect(() => {
    if (!allowed) router.replace('/memorize');
  }, [allowed]);
  if (!allowed || !learnerId) return null;

  if (!hydrated) {
    return (
      <SkyPage eyebrow={copy.skyEyebrowPlan} title={copy.planTitle} onClose={exit}>
        <Loading />
      </SkyPage>
    );
  }
  return (
    <WeekdayPlanSetup
      key={learnerId}
      initial={entry?.plan ?? null}
      onClose={exit}
      onSave={(plan) => {
        useWeekdayPlan.getState().setPlan(learnerId, plan);
        exit();
      }}
      onRemove={() => {
        useWeekdayPlan.getState().clearPlan(learnerId);
        exit();
      }}
    />
  );
}
