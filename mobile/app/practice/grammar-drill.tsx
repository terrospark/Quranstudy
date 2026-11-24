import { router, useLocalSearchParams } from 'expo-router';
import { GrammarDrill } from '../../src/features/grammar/GrammarDrill';

const close = () => (router.canGoBack() ? router.back() : router.replace('/memorize'));

/** A grammar drill: one topic (`?topic=`) or mixed practice (`?mixed=1`, also the fallback). */
export default function GrammarDrillRoute() {
  const { topic } = useLocalSearchParams<{ topic?: string; mixed?: string }>();
  // The SwiftUI screen arrives in Task 6: `swiftUIScreens() ? GrammarDrillSwift : GrammarDrill`.
  const Screen = GrammarDrill;
  return <Screen topicId={topic || undefined} onClose={close} />;
}
