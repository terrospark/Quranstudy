import { Redirect } from 'expo-router';
import { config } from '../../src/config';
import { RoadmapScreen } from '../../src/features/learnRoadmap/RoadmapScreen';

/** The general-Arabic roadmap (ADR 0023). Off unless EXPO_PUBLIC_ROADMAP=1: its text is English only. */
export default function RoadmapPage() {
  if (!config.roadmapEnabled) return <Redirect href="/learn" />;
  return <RoadmapScreen />;
}
