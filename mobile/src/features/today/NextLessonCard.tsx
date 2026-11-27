import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Card } from '../../ui/primitives/Card';
import type { TodayLesson } from './useTodayCards';

export const lessonLine = (lesson: TodayLesson) =>
  lesson.first ? copy.firstLessonCard(lesson.minutes) : copy.nextLessonCard(lesson.minutes);

/** The next lesson in the course; tapping it opens that lesson. */
export function NextLessonCard({ lesson }: { lesson: TodayLesson }) {
  const j = useJariya();
  const line = lessonLine(lesson);
  return (
    <Pressable
      testID="lesson-card"
      accessibilityRole="button"
      accessibilityLabel={`${line}, ${lesson.title}`}
      onPress={() => {
        void haptics.select();
        router.push(`/practice/lesson?id=${lesson.id}` as never);
      }}
      style={({ pressed }) => [styles.pad, pressed && styles.pressed]}
    >
      <Card style={styles.card}>
        <Text style={[styles.line, { color: j.soft }]}>{line}</Text>
        <Text style={[styles.title, { color: j.ink }]}>{lesson.title}</Text>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  pressed: { opacity: 0.78 },
  card: { padding: 18, gap: 6 },
  line: { fontFamily: 'Inter-Medium', fontSize: 14, lineHeight: 20 },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 18, lineHeight: 26 },
});
