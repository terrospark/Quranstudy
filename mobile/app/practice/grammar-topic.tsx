import { router, useLocalSearchParams } from 'expo-router';
import { GrammarTopicScreen } from '../../src/features/grammar/GrammarTopicScreen';

const back = () => (router.canGoBack() ? router.back() : router.replace('/memorize'));
const practise = (id: string) => router.push(`/practice/grammar-drill?topic=${encodeURIComponent(id)}`);

/** A grammar topic (`?id=`). SwiftUI on iOS lands in a later task; React Native everywhere until then. */
export default function GrammarTopicRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  // The SwiftUI screen arrives in Task 6: `swiftUIScreens() ? GrammarTopicSwift : GrammarTopicScreen`.
  const Screen = GrammarTopicScreen;
  return <Screen topicId={id ?? ''} onBack={back} onPractise={practise} />;
}
