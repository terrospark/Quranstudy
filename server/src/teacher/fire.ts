/**
 * Fractional Implicit Repetition (FIRe) over Jariya's ts-fsrs scheduler (ADR 0002 & ADR 0008).
 *
 * Strict invariant ("exposure != recall"):
 * - Passive reading / Mushaf scrolling NEVER awards FIRe credit.
 * - Only verified active comprehension events (ACTIVE_FIRE_ACTIONS) may trickle fractional
 *   stability credit down to prerequisite nodes whose current retrievability R < 0.95.
 */
import { scheduleWordReview, type StoredWordCard, type WordSchedule } from '../progress/fsrs.js';
import { computeRetrievability } from './knowledgeGraph.js';

export const ACTIVE_FIRE_ACTIONS = [
  'ayah_comprehension',
  'sarf_dissect',
  'fragment_snap',
  'irab_switchboard',
  'compressed_review',
] as const;

export type ActiveFireAction = (typeof ACTIVE_FIRE_ACTIONS)[number];

const ACTIVE_SET = new Set<string>(ACTIVE_FIRE_ACTIONS);

export interface FirePrerequisiteInput {
  nodeId: string;
  weight: number;
  card: StoredWordCard;
}

export interface FireCreditUpdate {
  nodeId: string;
  weight: number;
  retrievabilityBefore: number;
  stabilityBefore: number;
  stabilityAfter: number;
  dueOnAfter: string;
  schedule: WordSchedule;
}

export interface FireCreditResult {
  credited: FireCreditUpdate[];
  skipped: Array<{ nodeId: string; reason: 'unseen' | 'already_fresh' | 'invalid_weight' }>;
}

function addDaysIso(isoDate: string, days: number): string {
  const base = Date.parse(`${isoDate.slice(0, 10)}T00:00:00Z`);
  const next = new Date(base + Math.max(1, Math.round(days)) * 86_400_000);
  return next.toISOString().slice(0, 10);
}

/**
 * Computes fractional stability boosts for already-introduced prerequisite nodes when a Learner
 * passes a verified active comprehension check on an encompassing Quranic ayah.
 */
export function applyFireCredit(opts: {
  sourceAction: string;
  prerequisites: readonly FirePrerequisiteInput[];
  today: string;
  freshnessCeiling?: number;
}): FireCreditResult {
  if (!ACTIVE_SET.has(opts.sourceAction)) {
    throw new Error(
      `FIRe credit rejected for non-active action "${opts.sourceAction}": passive exposure cannot advance recall stability`,
    );
  }

  const ceiling = opts.freshnessCeiling ?? 0.95;
  const credited: FireCreditUpdate[] = [];
  const skipped: FireCreditResult['skipped'] = [];

  for (const prereq of opts.prerequisites) {
    if (!(prereq.weight > 0 && prereq.weight <= 1)) {
      skipped.push({ nodeId: prereq.nodeId, reason: 'invalid_weight' });
      continue;
    }

    const oldStability = prereq.card.stability ?? 0;
    if (prereq.card.reps <= 0 || oldStability <= 0) {
      skipped.push({ nodeId: prereq.nodeId, reason: 'unseen' });
      continue;
    }

    const r = computeRetrievability(prereq.card, opts.today);
    if (r >= ceiling) {
      skipped.push({ nodeId: prereq.nodeId, reason: 'already_fresh' });
      continue;
    }

    const fullGood = scheduleWordReview(prereq.card, 'good', opts.today);
    const deltaS = Math.max(0, fullGood.stability - oldStability);
    const newStability = Number((oldStability + prereq.weight * deltaS).toFixed(4));

    const oldInterval = Math.max(1, prereq.card.scheduled_days ?? 1);
    const fullInterval = Math.max(oldInterval, fullGood.scheduled_days);
    const newScheduledDays = Math.max(
      1,
      Math.round(oldInterval + prereq.weight * (fullInterval - oldInterval)),
    );
    const dueOnAfter = addDaysIso(opts.today, newScheduledDays);

    credited.push({
      nodeId: prereq.nodeId,
      weight: prereq.weight,
      retrievabilityBefore: r,
      stabilityBefore: oldStability,
      stabilityAfter: newStability,
      dueOnAfter,
      schedule: {
        ...fullGood,
        stability: newStability,
        scheduled_days: newScheduledDays,
        due_on: dueOnAfter,
        state: newStability >= 21 ? 'mastered' : fullGood.state,
      },
    });
  }

  return { credited, skipped };
}
