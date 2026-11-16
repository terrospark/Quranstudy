import { useLocalSearchParams } from 'expo-router';
import { WordSheet } from '../../src/features/reader/WordSheet';

export default function WordRoute() {
  const { loc = '' } = useLocalSearchParams<{ loc?: string }>();
  return <WordSheet loc={loc} />;
}
