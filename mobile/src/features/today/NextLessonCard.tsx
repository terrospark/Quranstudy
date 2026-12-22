import { router } from '../../navigation/router';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { chapterOf, surahName } from '../fatihah/prayerSurahs';
import { TodayRow } from './TodayRow';
import type { TodayLesson } from './useTodayCards';

export const lessonLine = (lesson: TodayLesson) => {
  const chapter = chapterOf(lesson.verseKey);
  return chapter === 1 ? copy.fatihahNextLesson(lesson.n) : copy.prayerNextLesson(surahName(chapter), lesson.n);
};
export const lessonRoute = (lesson: TodayLesson) => `/practice/teacher-session?verseKey=${lesson.verseKey}`;

/** The Learner's next ayah of Al-Fātiḥah or of a prayer surah; tapping it opens that ayah's lesson with the Malam. */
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
