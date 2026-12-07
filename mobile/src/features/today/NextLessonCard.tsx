import { router } from 'expo-router';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { TodayRow } from './TodayRow';
import type { TodayLesson } from './useTodayCards';

export const lessonLine = (lesson: TodayLesson) =>
  lesson.first ? copy.firstLessonCard(lesson.minutes) : copy.nextLessonCard(lesson.minutes);

/** The next lesson in the course; tapping it opens that lesson. */
export function NextLessonCard({ lesson }: { lesson: TodayLesson }) {
  const line = lessonLine(lesson);
  return (
    <TodayRow
      testID="lesson-card"
      icon="journey"
      tone="gold"
      subtitle={line}
      title={lesson.title}
      label={`${line}, ${lesson.title}`}
      onPress={() => {
        void haptics.select();
        router.push(`/practice/lesson?id=${lesson.id}` as never);
      }}
    />
  );
}
