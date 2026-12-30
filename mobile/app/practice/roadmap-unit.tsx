import { Redirect, useLocalSearchParams } from 'expo-router';
import { config } from '../../src/config';
import { RouteChapterScreen } from '../../src/features/grammar/RouteChapter';
import { useRouteLearnerId } from '../../src/features/grammar/routeStore';
import { unitById } from '../../src/features/learnRoadmap/levels';
import { useRoadmap } from '../../src/features/learnRoadmap/progressStore';

/**
 * One unit of the roadmap (a Level 1 chapter). Finishing it writes to the roadmap store only.
 * Off unless EXPO_PUBLIC_ROADMAP=1; an unknown unit id goes back to the roadmap.
 */
export default function RoadmapUnitPage() {
  const { unit } = useLocalSearchParams<{ unit?: string }>();
  const id = typeof unit === 'string' ? unit : '';
  const learnerId = useRouteLearnerId();
  const finished = useRoadmap((s) => (learnerId ? s.unitsDone[learnerId] : undefined)?.includes(id) ?? false);
  const markUnitDone = useRoadmap((s) => s.markUnitDone);
  if (!config.roadmapEnabled) return <Redirect href="/learn" />;
  if (!unitById(id)) return <Redirect href="/practice/roadmap" />;
  return (
    <RouteChapterScreen
      waypointId={id}
      completed={finished}
      onComplete={() => {
        if (learnerId) markUnitDone(learnerId, id);
      }}
    />
  );
}
