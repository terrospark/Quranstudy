import { useLocalSearchParams } from 'expo-router';
import { TajweedLegend } from '../../src/features/reader/TajweedLegend';

export default function TajweedRoute() {
  const { chapter } = useLocalSearchParams<{ chapter?: string }>();
  const id = Number(chapter);
  return <TajweedLegend chapter={Number.isInteger(id) && id > 0 ? id : undefined} />;
}
