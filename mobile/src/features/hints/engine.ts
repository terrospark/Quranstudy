import type { TipId } from '../../state/tips';
import { HINTS, type HintId, type HintScreen } from './catalog';

/** At most this many hints in one visit to a screen. */
export const MAX_PER_VISIT = 2;
/** A hint skipped this many times is not offered again. */
export const RETIRE_AFTER_SKIPS = 2;

export interface Visit {
  shown: HintId[];
  skipped: boolean;
}

export interface Settled {
  done: readonly HintId[];
  skips: Partial<Record<HintId, number>>;
  oldSeen: readonly TipId[];
}

/** Done, skipped enough, or already covered by the old one-flag-per-screen tip. */
export function isSettled(id: HintId, s: Settled): boolean {
  if (s.done.includes(id)) return true;
  if ((s.skips[id] ?? 0) >= RETIRE_AFTER_SKIPS) return true;
  const def = HINTS.find((h) => h.id === id);
  return !!def?.legacy && s.oldSeen.includes(def.legacy);
}

/** The one hint to show now, or null. Pure: the caller says what is eligible and what happened. */
export function nextHint(input: {
  screen: HintScreen;
  eligible: readonly HintId[];
  done: readonly HintId[];
  skips: Partial<Record<HintId, number>>;
  stopped: boolean;
  oldSeen: readonly TipId[];
  visit: Visit;
}): HintId | null {
  const { screen, eligible, done, skips, stopped, oldSeen, visit } = input;
  if (stopped || visit.skipped || visit.shown.length >= MAX_PER_VISIT) return null;
  const found = HINTS.find(
    (h) =>
      h.screen === screen &&
      eligible.includes(h.id) &&
      !visit.shown.includes(h.id) &&
      !isSettled(h.id, { done, skips, oldSeen }),
  );
  return found ? found.id : null;
}
