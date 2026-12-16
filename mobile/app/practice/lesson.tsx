import { useLocalSearchParams } from 'expo-router';
import { router } from '../../src/navigation/router';
import { QuranLessonScreen } from '../../src/features/lessons/QuranLessonScreen';
import { QuranLessonSwift } from '../../src/features/lessons/swift/QuranLessonSwift';
import { swiftUIScreens } from '../../src/ui/swift/available';

const close = () => (router.canGoBack() ? router.back() : router.replace('/learn'));

export default function PracticeLessonRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const Screen = swiftUIScreens() ? QuranLessonSwift : QuranLessonScreen;
  const lessonId = id || 'stage1-lesson-1';
  return <Screen key={lessonId} lessonId={lessonId} onClose={close} />;
}
