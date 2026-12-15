import { useLocalSearchParams } from 'expo-router';
import { TeacherSessionScreen } from '../../src/features/teacher/TeacherSessionScreen';

/** An Ayah Lesson. `?verseKey=1:N` makes it that ayah's lesson in the Al-Fātiḥah journey. */
export default function TeacherSessionRoute() {
  const { verseKey } = useLocalSearchParams<{ verseKey?: string }>();
  const key = typeof verseKey === 'string' && /^1:[1-7]$/.test(verseKey) ? verseKey : null;
  return <TeacherSessionScreen key={key ?? 'auto'} verseKey={key} />;
}
