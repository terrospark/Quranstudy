import { queryClient } from '../api/queryClient';
import { forgetSavedCache } from '../api/persistCache';
import { forgetBatched } from '../api/batched';
import { wipeAll } from '../sync/outbox';
import { usePlayer } from '../audio/player';
import { useDailySession } from './dailySession';
import { useCelebration, useLearner } from './learner';
import { usePlayback } from './playback';
import { usePlayRange } from './playRange';
import { useReaderPosition } from './readerPosition';
import { GUEST_OWNER, switchPersonalScope } from './personalScope';
import { useBookmarks } from './bookmarks';
import { useUserHighlights } from '../features/reader/userHighlights';
import { useHeardInSalah } from '../features/fatihah/heardInSalah';
import { useMushafHighlights } from '../features/reader/mushafHighlights';
import { useChildDevice } from './childDevice';
import { useSleepTimer } from '../audio/sleepTimer';
import { clearQuranLockLocal } from '../features/quranLock/clearLocal';
import { publishWidgets } from '../native/jariyaWidgets';
import { neutralPortion } from '../features/widgets/faces';
import { rescheduleReminders } from '../features/reminders/notifications';
import { usePortionChoice } from '../features/onboarding/portionChoice';
import { useWelcome } from './welcome';

/**
 * Drops what the signed-out user left behind on screen (shared family phone).
 * Unsynced writes are kept: each account has its own queue, so nobody else can
 * replay them, and they are sent when that account next signs in. Reading done
 * offline must still count. Only deleting the account wipes the queues.
 */
export function resetSignedOutState(opts: { accountDeleted?: boolean } = {}): void {
  queryClient.clear();
  forgetBatched();
  void forgetSavedCache().catch(() => {});
  if (opts.accountDeleted) void wipeAll();
  // Shared phone: the next person must not inherit a child's native lock.
  clearQuranLockLocal();
  usePlayer.getState().stop();
  useSleepTimer.getState().clear();
  useLearner.getState().setLearner(null);
  useLearner.getState().rememberActive(null);
  useCelebration.setState({ shown: {} });
  usePlayback.setState({ prefs: {} });
  usePlayRange.getState().reset();
  useDailySession.getState().clear();
  useReaderPosition.setState({ lastReaderPath: null, lastReaderPaths: {} });
  if (opts.accountDeleted) {
    // A deleted account takes its marks with it; anyone else's on the phone stay.
    useBookmarks.getState().clear();
    useUserHighlights.setState(useUserHighlights.getInitialState(), true);
    useMushafHighlights.getState().clear();
    useHeardInSalah.setState({ last: {} });
  }
  // Bookmarks and highlights stay saved for the person who signed out; the phone shows the guest's.
  void switchPersonalScope(GUEST_OWNER);
  useChildDevice.getState().set(null);
  // The welcome answers (who it is for, Arabic level, the day) belonged to the person who left.
  // Without this the next account made on the phone was given their level, goal and day.
  useWelcome.getState().forget();
  usePortionChoice.getState().setPending(null);
  // The home screen must not keep showing the last person's portion.
  publishWidgets({ portion: [neutralPortion()] });
  // The reminders were the signed-out Learner's. Cleared here, on a real sign-out, and not whenever
  // auth reads 'out' (offline with an expired token reads 'out' too).
  try {
    void rescheduleReminders(null).catch(() => {});
  } catch {
    // ignore
  }
}
