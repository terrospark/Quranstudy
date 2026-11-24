import { router, useLocalSearchParams } from 'expo-router';
import { GrammarDrill } from '../../src/features/grammar/GrammarDrill';
import { GrammarDrillSwift } from '../../src/features/grammar/swift/GrammarDrillSwift';
import { swiftUIScreens } from '../../src/ui/swift/available';

const close = () => (router.canGoBack() ? router.back() : router.replace('/memorize'));

/** A grammar drill: one topic (`?topic=`) or mixed practice (`?mixed=1`, also the fallback). SwiftUI on iOS. */
export default function GrammarDrillRoute() {
  const { topic } = useLocalSearchParams<{ topic?: string; mixed?: string }>();
  const Screen = swiftUIScreens() ? GrammarDrillSwift : GrammarDrill;
  return <Screen topicId={topic || undefined} onClose={close} />;
}
