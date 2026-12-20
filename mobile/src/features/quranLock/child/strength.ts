import { quranSelfLockNative } from '../../../native/quranSelfLock';

/**
 * A Firm lock (Apple's child permission, which a child cannot remove in iPhone Settings) is built
 * behind this switch but not offered yet: it needs a real child Apple account to try (Phase 6).
 */
export const FIRM_LOCK_ENABLED = false;

export type StrengthProblem = 'not_child' | 'denied' | 'cancelled' | 'conflict';
export type StrengthResult = { strength: 'firm' | 'soft' } | { problem: StrengthProblem };

/** Asks Apple for the Screen Time permission that gives the strength: child for Firm, the owner's for Soft. */
export async function requestStrength(firm: boolean): Promise<StrengthResult> {
  const result = await quranSelfLockNative.requestAuthorization(firm ? 'child' : 'individual');
  if (result === 'approved') return { strength: firm ? 'firm' : 'soft' };
  if (result === 'cancelled' || result === 'not_child' || result === 'conflict') return { problem: result };
  return { problem: 'denied' };
}
