import { PrayerGuard } from '../adhkar/AdhkarCard';
import { localDay } from '../../state/adhkar';
import type { DailyPortionState } from '../../api/types';
import { haptics } from '../../haptics';
import { TodayRow } from './TodayRow';
import { useAdhkarStep, useAdhkarStepAt, type AdhkarStepModel } from './useAdhkarStep';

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

function Live({ state }: { state: DailyPortionState | undefined }) {
  return <Row step={useAdhkarStep(state)} />;
}

function Plain({ state }: { state: DailyPortionState | undefined }) {
  return <Row step={useAdhkarStepAt(state, null, new Date())} />;
}

/**
 * The morning or evening adhkar as part of the day, under the portion on Today. Drawn only when the
 * Learner has added the adhkar to their day. If the prayer data cannot be read, the clock decides.
 */
export function AdhkarStep({ state }: { state: DailyPortionState | undefined }) {
  if (!state?.settings?.includeAdhkar) return null;
  return (
    <PrayerGuard key={localDay(new Date())} fallback={<Plain state={state} />}>
      <Live state={state} />
    </PrayerGuard>
  );
}
