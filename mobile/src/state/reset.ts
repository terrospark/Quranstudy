import { queryClient } from '../api/queryClient';
import { usePlayer } from '../audio/player';
import { useDailySession } from './dailySession';
import { useCelebration, useLearner } from './learner';
import { usePlayback } from './playback';
import { usePlayRange } from './playRange';
import { useReaderPosition } from './readerPosition';
import { resetTabBar } from './tabBar';

/** Drops everything the signed-out user left behind (shared family phone). */
export function resetSignedOutState(): void {
  queryClient.clear();
  usePlayer.getState().stop();
  useLearner.getState().setLearner(null);
  useCelebration.setState({ shown: {} });
  usePlayback.setState({ prefs: {} });
  usePlayRange.getState().reset();
  useDailySession.getState().clear();
  useReaderPosition.setState({ lastReaderPath: null });
  resetTabBar();
}
