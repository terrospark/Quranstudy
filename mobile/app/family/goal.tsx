import { familyText } from '../../src/features/family/familyText';
import { GOAL_LABELS, useUpdateLearner, type Goal } from '../../src/api/family';
import type { Learner } from '../../src/api/types';
import { ProfileSheet, SheetError } from '../../src/features/family/ProfileSheet';
import { useAutoSave } from '../../src/features/family/useAutoSave';
import { SegmentedControl } from '../../src/ui/native/SegmentedControl';

const GOALS = Object.keys(GOAL_LABELS) as Goal[];

function GoalForm({ learner }: { learner: Learner }) {
  const update = useUpdateLearner(learner.id);
  const goal = useAutoSave<Goal>(learner.goal, (g) => update.mutateAsync({ goal: g }), familyText('saveFailed'));
  return (
    <>
      <SegmentedControl label={familyText('mainGoal')} options={GOALS.map((value) => ({ value, label: GOAL_LABELS[value] }))} value={goal.value} onChange={(g) => goal.commit(g)} />
      <SheetError message={goal.error} />
    </>
  );
}

/** The main goal; each choice saves at once. */
export default function GoalSheet() {
  return <ProfileSheet title={familyText('mainGoal')}>{(l) => <GoalForm learner={l} />}</ProfileSheet>;
}
