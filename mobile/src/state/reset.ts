import { queryClient } from '../api/queryClient';
import { wipeAll } from '../sync/outbox';
import { usePlayer } from '../audio/player';
import { useDailySession } from './dailySession';
import { useCelebration, useLearner } from './learner';
import { usePlayback } from './playback';
import { usePlayRange } from './playRange';
import { useReaderPosition } from './readerPosition';
import { useBookmarks } from './bookmarks';
import { useChildDevice } from './childDevice';
import { useSleepTimer } from '../audio/sleepTimer';
import { clearQuranLockLocal } from '../features/quranLock/clearLocal';

/**
 * Drops everything the signed-out user left behind (shared family phone).
 * The durable outbox is wiped asynchronously but never awaited: sign-out must
 * be instant, and per-account keys guarantee no cross-account replay even if a
 * write is mid-drain when the key is removed.
 */
export function resetSignedOutState(): void {
  queryClient.clear();
  void wipeAll();
  // Shared phone: the next person must not inherit a child's native lock.
  clearQuranLockLocal();
  usePlayer.getState().stop();
  useSleepTimer.getState().clear();
  useLearner.getState().setLearner(null);
  useCelebration.setState({ shown: {} });
  usePlayback.setState({ prefs: {} });
  usePlayRange.getState().reset();
  useDailySession.getState().clear();
  useReaderPosition.setState({ lastReaderPath: null, lastReaderPaths: {} });
  useBookmarks.getState().clear();
  useChildDevice.getState().set(null);
}
