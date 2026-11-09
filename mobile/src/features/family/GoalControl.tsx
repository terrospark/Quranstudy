import { Text, View } from 'react-native';
import { GOAL_LABELS, type Goal } from '../../api/family';
import { useJariya } from '../../theme/theme';
import { Segmented } from '../../ui/Segmented';

const OPTIONS = (Object.keys(GOAL_LABELS) as Goal[]).map((value) => ({ value, label: GOAL_LABELS[value] }));

export function GoalControl({
  goal,
  error,
  onChange,
}: {
  goal: Goal;
  error?: string | null;
  onChange: (goal: Goal) => void;
}) {
  const j = useJariya();
  return (
    <View style={{ gap: 6 }}>
      <Segmented label="Main goal" options={OPTIONS} value={goal} onChange={onChange} />
      {error && (
        <Text accessibilityRole="alert" style={{ fontFamily: 'Inter-Regular', fontSize: 14, color: j.error }}>
          {error}
        </Text>
      )}
    </View>
  );
}
