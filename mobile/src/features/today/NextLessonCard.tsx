import { router } from '../../navigation/router';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { TodayRow } from './TodayRow';
import type { TodayLesson } from './useTodayCards';

export const lessonLine = (lesson: TodayLesson) => copy.fatihahNextLesson(lesson.n);
export const lessonRoute = (lesson: TodayLesson) => `/practice/teacher-session?verseKey=${lesson.verseKey}`;

/** The Learner's next ayah of Al-Fātiḥah; tapping it opens that ayah's lesson with the Malam. */
export function NextLessonCard({ lesson }: { lesson: TodayLesson }) {
  const line = lessonLine(lesson);
  return (
    <TodayRow
      testID="lesson-card"
      icon="journey"
      tone="gold"
      subtitle={line}
      title={copy.fatihahSit}
      label={`${line}, ${copy.fatihahSit}`}
      onPress={() => {
        void haptics.select();
        router.push(lessonRoute(lesson) as never);
      }}
    />
  );
}
