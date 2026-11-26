import { router, useLocalSearchParams } from 'expo-router';
import { PlaygroundScreen } from '../../src/features/grammar/PlaygroundScreen';

const close = () => (router.canGoBack() ? router.back() : router.replace('/memorize'));

export default function GrammarPlaygroundRoute() {
  const { chapter, verse, start } = useLocalSearchParams<{ chapter?: string; verse?: string; start?: string }>();
  const c = chapter ? Number.parseInt(chapter, 10) : 1;
  const v = verse ? Number.parseInt(verse, 10) : 2;
  return (
    <PlaygroundScreen
      initialChapter={Number.isFinite(c) ? c : 1}
      initialVerse={Number.isFinite(v) ? v : 2}
      startInQuiz={start === 'quiz' || Boolean(chapter && verse)}
      onClose={close}
    />
  );
}
