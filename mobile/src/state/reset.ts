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
 * Drops what the signed-out user left behind on screen (shared family phone).
 * Unsynced writes are kept: each account has its own queue, so nobody else can
 * replay them, and they are sent when that account next signs in. Reading done
 * offline must still count. Only deleting the account wipes the queues.
 */
export function resetSignedOutState(opts: { accountDeleted?: boolean } = {}): void {
  queryClient.clear();
  if (opts.accountDeleted) void wipeAll();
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
