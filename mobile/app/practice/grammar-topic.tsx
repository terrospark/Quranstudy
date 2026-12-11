import { router, useLocalSearchParams } from 'expo-router';
import { GrammarTopicScreen } from '../../src/features/grammar/GrammarTopicScreen';

const back = () => (router.canGoBack() ? router.back() : router.replace('/learn' as never));
const practise = (id: string) => router.push(`/practice/grammar-drill?topic=${encodeURIComponent(id)}`);

/** A grammar topic (`?id=`), React Native on every platform (ADR 0011). */
export default function GrammarTopicRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <GrammarTopicScreen topicId={id ?? ''} onBack={back} onPractise={practise} />;
}
