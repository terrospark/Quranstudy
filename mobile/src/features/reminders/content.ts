import { copy } from '../../copy';
import type { PlannedReminder } from './plan';
import type { ReminderKind } from './prefs';

export type ReminderRoute = '/today' | '/review' | '/practice/word-path';

/** Payload on every notification we schedule; the prayer scheduler never touches these. */
export type ReminderData = {
  jariyaReminder: true;
  kind: ReminderKind;
  learnerId: string;
  route: ReminderRoute;
};

const ROUTES: readonly string[] = ['/today', '/review', '/practice/word-path'];

export function reminderContent(
  r: PlannedReminder,
  learnerId: string,
): { title: string; body: string; sound: 'default'; data: ReminderData } {
  if (r.kind === 'portion') {
    return {
      title: copy.reminderPortionTitle,
      body: r.catchUp ? copy.reminderPortionCatchUp : copy.reminderPortionBody,
      sound: 'default',
      data: { jariyaReminder: true, kind: 'portion', learnerId, route: '/today' },
    };
  }
  return {
    title: copy.reminderReviewTitle,
    body: copy.reminderReviewBody(r.due),
    sound: 'default',
    data: {
      jariyaReminder: true,
      kind: 'review',
      learnerId,
      route: r.hifzFirst ? '/review' : '/practice/word-path',
    },
  };
}

export function isReminderData(v: unknown): v is ReminderData {
  if (!v || typeof v !== 'object') return false;
  const d = v as Record<string, unknown>;
  return (
    d.jariyaReminder === true &&
    (d.kind === 'portion' || d.kind === 'review') &&
    typeof d.learnerId === 'string' &&
    typeof d.route === 'string' &&
    ROUTES.includes(d.route)
  );
}

/** Tap on the "Open Jariya" notification posted by the iPhone self-lock shield (QuranLockShieldAction). */
export interface QuranLockTapData {
  jariyaQuranLock: true;
  route: '/today';
}

export function isQuranLockData(v: unknown): v is QuranLockTapData {
  if (!v || typeof v !== 'object') return false;
  const d = v as Record<string, unknown>;
  return d.jariyaQuranLock === true && d.route === '/today';
}
