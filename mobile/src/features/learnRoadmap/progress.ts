/**
 * Pure progress rules for the general-Arabic roadmap: how a rule is done, how the old Ladder's
 * chapter progress carries over to rules, and the counts. No storage here, so each rule is testable.
 */
import type { Climb, Climbs } from '../grammar/routeStore';
import { NO_MATCH, RUNG_RULE_IDS } from './rungMap';

export type { Climb, Climbs };

/** Rung ids that feed each rule id, from RUNG_RULE_IDS. */
const RULE_RUNGS: Readonly<Record<string, readonly string[]>> = (() => {
  const out: Record<string, string[]> = {};
  for (const [rung, ruleIds] of Object.entries(RUNG_RULE_IDS)) {
    for (const ruleId of ruleIds) (out[ruleId] ??= []).push(rung);
  }
  return out;
})();

export interface SeedResult {
  rulesDone: string[];
  climbs: Record<string, Climb>;
}

/**
 * Turns the old Ladder's chapter progress into rule progress.
 *
 * - A rule is done only when every chapter that teaches it is done (several chapters can share a rule).
 * - A rule gets a climb only when every one of its chapters has one. Its `n` is the lowest of them,
 *   its `at` the earliest, and `again` is kept if any chapter had it. A chapter done with no climb
 *   (the Learner knew it already) leaves the rule done with no climb, so it is never steadied.
 */
export function seedFromRoute(done: readonly string[], climbs: Climbs): SeedResult {
  const doneSet = new Set(done);
  const rulesDone: string[] = [];
  const outClimbs: Record<string, Climb> = {};

  for (const [ruleId, rungs] of Object.entries(RULE_RUNGS)) {
    if (!rungs.every((r) => doneSet.has(r))) continue;
    rulesDone.push(ruleId);
    const parts = rungs.map((r) => climbs[r]);
    if (parts.some((c) => c === undefined)) continue;
    const found = parts as Climb[];
    const climb: Climb = {
      at: Math.min(...found.map((c) => c.at)),
      n: Math.min(...found.map((c) => c.n)),
    };
    if (found.some((c) => c.again)) climb.again = true;
    outClimbs[ruleId] = climb;
  }
  return { rulesDone, climbs: outClimbs };
}

/** Counts of done rules out of the total, for the roadmap's progress line. */
export function ruleTally(rulesDone: readonly string[], total: number) {
  return { done: new Set(rulesDone).size, total };
}

/** How many words the Learner has in the word state. */
export function wordsLearned(wordState: Readonly<Record<string, unknown>>): number {
  return Object.keys(wordState).length;
}

/** Word milestones from the plan (marketing page). The 2,500 one is not reachable until more words exist. */
export const WORD_MILESTONES = [1, 150, 500, 1000, 2500] as const;

/** The highest milestone reached by a word count, or 0 before the first word. */
export function milestoneFor(words: number): number {
  let reached = 0;
  for (const m of WORD_MILESTONES) if (words >= m) reached = m;
  return reached;
}

/** Every chapter id is either mapped to rules or listed as no match, and never both. */
export function unmatchedRungs(allRungIds: readonly string[]): string[] {
  const mapped = new Set(Object.keys(RUNG_RULE_IDS));
  const none = new Set(NO_MATCH);
  return allRungIds.filter((id) => mapped.has(id) === none.has(id));
}
