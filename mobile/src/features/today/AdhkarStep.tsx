import { PrayerGuard } from '../adhkar/AdhkarCard';
import { localDay } from '../../state/adhkar';
import type { DailyPortionState } from '../../api/types';
import { haptics } from '../../haptics';
import { TodayRow } from './TodayRow';
import { adhkarStepWanted, useAdhkarStep, useAdhkarStepAt, type AdhkarStepModel } from './useAdhkarStep';
import { useLockRequiresAdhkar } from './useLockRequiresAdhkar';

function Row({ step }: { step: AdhkarStepModel | null }) {
  if (!step) return null;
  return (
    <TodayRow
      testID="adhkar-step"
      icon={step.done ? 'check' : step.slot === 'morning' ? 'sun' : 'star'}
      tone="gold"
      subtitle={step.subtitle}
      title={step.title}
      label={step.a11yLabel}
      onPress={() => {
        void haptics.select();
        step.open();
      }}
    />
  );
}

function Live({ state, lock }: { state: DailyPortionState | undefined; lock: boolean }) {
  return <Row step={useAdhkarStep(state, lock)} />;
}

function Plain({ state, lock }: { state: DailyPortionState | undefined; lock: boolean }) {
  return <Row step={useAdhkarStepAt(state, null, new Date(), lock)} />;
}

/**
 * The morning or evening adhkar as part of the day, under the portion on Today. Drawn when the
 * Learner has added the adhkar to their day, or the parent's Quran Lock waits for them. If the prayer data cannot be read, the clock decides.
 */
export function AdhkarStep({ state }: { state: DailyPortionState | undefined }) {
  const lock = useLockRequiresAdhkar();
  if (!adhkarStepWanted(state, lock)) return null;
  return (
    <PrayerGuard key={localDay(new Date())} fallback={<Plain state={state} lock={lock} />}>
      <Live state={state} lock={lock} />
    </PrayerGuard>
  );
}
