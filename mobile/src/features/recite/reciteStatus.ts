import { copy } from '../../copy';
import { countMarks, type ReciteMark } from './reciteMarks';
import type { ReciteView, ReciteWord } from './useReciteSession';

/** The one line under the close button: what is happening now, in plain words. */
export function reciteStatusLine(view: Pick<ReciteView, 'listening' | 'complete' | 'stopNote' | 'said' | 'tries'>, words: readonly ReciteWord[], marks: readonly ReciteMark[]): string {
  if (view.complete) {
    const c = countMarks(marks);
    return c.pause + c.slip + c.peek + c.saidForYou === 0 ? copy.reciteDoneClean : copy.reciteDoneCounts(c.pause, c.slip, c.peek, c.saidForYou);
  }
  const at = words[view.said];
  if (at?.state === 'correcting') return copy.reciteListen;
  if (at?.state === 'retry') return view.tries >= 2 ? copy.reciteOnceMore : copy.reciteNotQuite;
  if (view.listening) {
    if (!at) return copy.reciteTakeYourTime;
    const prev = words[view.said - 1];
    if (prev && prev.ayah !== at.ayah) return copy.reciteJoining(prev.ayah, at.ayah);
    return copy.reciteListeningAyah(at.ayah);
  }
  switch (view.stopNote) {
    case 'interrupted':
      return copy.reciteStarInterrupted;
    case 'quiet':
      return copy.reciteStarQuiet;
    case 'start-failed':
      return copy.reciteStarStartFailed;
    case 'audio':
    case 'model':
      return copy.reciteStarStopped;
    default:
      return view.said === 0 ? copy.reciteReady : copy.recitePaused;
  }
}

export type ChoosingState = 'ready' | 'pending' | 'failed';

/**
 * Before the first word, while the learner may still move where the passage ends. With a screen reader the page
 * can't be tapped (the dock moves the end), so the tap is not offered.
 */
export function choosingStatusLine(state: ChoosingState, stop: number, moved: boolean, canTap: boolean): string {
  if (state === 'pending') return copy.reciteGettingReady;
  if (state === 'failed') return copy.reciteEndFailed;
  if (moved) return copy.reciteEndsAt(stop);
  return canTap ? copy.reciteTapToEnd : copy.reciteReady;
}

/** A peek is offered while the learner is stopped or stuck, never mid-flow. */
export function canPeekAt(view: Pick<ReciteView, 'listening' | 'complete' | 'said'>, words: readonly ReciteWord[]): boolean {
  if (view.complete) return false;
  const at = words[view.said];
  if (!at) return false;
  if (at.state === 'retry' || at.state === 'correcting') return true;
  return !view.listening && view.said > 0;
}
