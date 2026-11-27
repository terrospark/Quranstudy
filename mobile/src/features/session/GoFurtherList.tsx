import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import type { StepKind } from '../../state/dailySession';
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { lessonLine } from '../today/NextLessonCard';
import type { TodayLesson } from '../today/useTodayCards';

type Props = {
  steps: StepKind[];
  lesson: TodayLesson | null;
  onStep: (kind: StepKind) => void;
  onLesson: () => void;
};

/** What can still be done today after the portion: one row per optional step, then the next lesson. */
export function GoFurtherList({ steps, lesson, onStep, onLesson }: Props) {
  const j = useJariya();
  // Reading is the portion itself, already done by the time this shows.
  const kinds = steps.filter((kind) => kind !== 'read');
  if (!kinds.length && !lesson) return null;
  const row = (key: string, label: string, title: string | null, onPress: () => void, first: boolean) => (
    <Pressable
      key={key}
      accessibilityRole="button"
      accessibilityLabel={title ? `${label}, ${title}` : label}
      onPress={onPress}
      style={({ pressed }) => [styles.row, !first && { borderTopColor: j.outline, borderTopWidth: StyleSheet.hairlineWidth }, pressed && styles.pressed]}
    >
      <View style={styles.words}>
        <Text style={[styles.label, { color: j.ink }]}>{label}</Text>
        {title ? <Text style={[styles.title, { color: j.soft }]}>{title}</Text> : null}
      </View>
      <Text importantForAccessibility="no" accessibilityElementsHidden style={[styles.chevron, { color: j.soft }]}>
        ›
      </Text>
    </Pressable>
  );
  return (
    <View testID="go-further" style={[styles.card, { backgroundColor: j.surface, borderColor: j.outline }]}>
      <Text accessibilityRole="header" style={[styles.heading, { color: j.ink }]}>
        {copy.goFurther}
      </Text>
      {kinds.map((kind, i) => row(kind, copy.stepLabel[kind], null, () => onStep(kind), i === 0))}
      {lesson ? row('lesson', lessonLine(lesson), lesson.title, onLesson, kinds.length === 0) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: 'stretch', paddingHorizontal: 16, paddingTop: 16, paddingBottom: 6, borderRadius: 22, borderWidth: 1 },
  heading: { fontFamily: 'Inter-SemiBold', fontSize: 15, lineHeight: 22, paddingBottom: 6 },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  pressed: { opacity: 0.7 },
  words: { flex: 1, minWidth: 0, gap: 2 },
  label: { fontFamily: 'Inter-Medium', fontSize: 16, lineHeight: 22 },
  title: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  chevron: { fontFamily: 'Inter-Regular', fontSize: 20, lineHeight: 22 },
});
