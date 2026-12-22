import { useLocalSearchParams } from 'expo-router';
import { isJourneyAyah } from '../../src/features/fatihah/prayerSurahs';
import { TeacherSessionScreen } from '../../src/features/teacher/TeacherSessionScreen';

/** An Ayah Lesson. `?verseKey=` makes it that ayah's lesson in the journey: Al-Fātiḥah, or a prayer surah. */
export default function TeacherSessionRoute() {
  const { verseKey } = useLocalSearchParams<{ verseKey?: string }>();
  const key = typeof verseKey === 'string' && isJourneyAyah(verseKey) ? verseKey : null;
  return <TeacherSessionScreen key={key ?? 'auto'} verseKey={key} />;
}
