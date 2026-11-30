import { router, useLocalSearchParams } from 'expo-router';
import { GrammarTopicScreen } from '../../src/features/grammar/GrammarTopicScreen';
import { GrammarTopicSwift } from '../../src/features/grammar/swift/GrammarTopicSwift';
import { swiftUIScreens } from '../../src/ui/swift/available';

const back = () => (router.canGoBack() ? router.back() : router.replace('/learn' as never));
const practise = (id: string) => router.push(`/practice/grammar-drill?topic=${encodeURIComponent(id)}`);

/** A grammar topic (`?id=`): SwiftUI on iOS, React Native elsewhere. */
export default function GrammarTopicRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const Screen = swiftUIScreens() ? GrammarTopicSwift : GrammarTopicScreen;
  return <Screen topicId={id ?? ''} onBack={back} onPractise={practise} />;
}
