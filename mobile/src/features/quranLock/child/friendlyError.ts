import { ApiError } from '../../../api/errors';
import { copy } from '../../../copy';

/**
 * Plain words for what the server said no to on a child's iPhone. A Parent PIN refusal, a lock-out
 * and the Quran Lock set-up rules each have their own line; anything else is the generic line, never
 * the server's own English.
 */
export function friendlyLockError(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.code === 'wrong_pin') return copy.quranChildWrongPin;
    if (e.code === 'locked' || e.status === 429) return copy.quranChildPinLocked;
    if (e.code === 'parent_pin_required') return copy.quranLockPinNeeded;
    if (e.code === 'daily_goal_required') return copy.quranLockGoalNeeded;
    if (e.code === 'consent_required') return copy.quranLockNoConsent;
    if (e.code === 'setup_on_device_required') return copy.quranChildSetupOnPhone;
  }
  return copy.quranLockGeneric;
}
