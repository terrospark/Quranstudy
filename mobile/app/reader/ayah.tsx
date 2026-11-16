import { useLocalSearchParams } from 'expo-router';
import { AyahActions } from '../../src/features/reader/AyahActions';

export default function AyahRoute() {
  const { key = '' } = useLocalSearchParams<{ key?: string }>();
  return <AyahActions verseKey={key} />;
}
