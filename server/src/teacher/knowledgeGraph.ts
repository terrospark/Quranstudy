/**
 * Pure 4-Layer Quranic Comprehension Knowledge Graph (QCKG) math, BKT mastery updates,
 * FSRS retrievability, 4-level fading lens levels, and age-adaptive terminology resolver.
 */
import type { StoredWordCard } from '../progress/fsrs.js';

export type FocusTrackType =
  'prayer_surahs' | 'juz_amma' | 'hifz_current' | 'daily_portion' | 'custom_surah';

export type AgeBand = 'under_13' | '13_17' | '18_plus';
export type TerminologyMode = 'intuitive' | 'progressive' | 'classical';

/** 0 = unseen (gloss + clitic hint), 1 = learning (underline, tap for hint), 2 = established (gold tint), 3 = mastered (pure Mushaf ink). */
export type FadingLevel = 0 | 1 | 2 | 3;

export const DEFAULT_FIRE_WEIGHTS: Record<string, number> = {
  lemma: 0.4,
  root: 0.4,
  wazn: 0.3,
  clitic: 0.25,
  particle: 0.25,
  fragment_skill: 0.3,
  clause_skill: 0.3,
};

/**
 * Resolves how grammatical terminology is presented based on age_band and adult preference (ADR 0008):
 * - under_13: always plain intuitive labels ("Doer / Receiver", "Word Family", "Connected Pair").
 * - 13_17: progressive reveal (intuitive first, classical Arabic term alongside).
 * - 18_plus: progressive by default, or full classical Arabic terminology from Day 1 when toggled.
 */
export function resolveTerminologyMode(
  ageBand: AgeBand | string | null | undefined,
  showClassicalTerms: boolean,
): TerminologyMode {
  if (ageBand === 'under_13') return 'intuitive';
  if (ageBand === '18_plus' && showClassicalTerms) return 'classical';
  return 'progressive';
}

function daysBetween(earlierIso: string, laterIso: string): number {
  const a = Date.parse(`${earlierIso.slice(0, 10)}T00:00:00Z`);
  const b = Date.parse(`${laterIso.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.max(0, (b - a) / 86_400_000);
}

/**
 * FSRS power-forgetting curve retrievability R(t, S) in [0, 1]:
 *   R(t, S) = (1 + (19 / 81) * (t / S)) ^ (-0.5)
 * Returns 0 for unseen cards (no stability / reps === 0).
 */
export function computeRetrievability(
  card: Pick<StoredWordCard, 'stability' | 'reps' | 'last_reviewed_on' | 'last_reviewed_at'> | null,
  today: string,
): number {
  if (!card || card.reps <= 0 || card.stability === null || card.stability <= 0) return 0;
  const lastDate =
    card.last_reviewed_on ??
    (card.last_reviewed_at
      ? (typeof card.last_reviewed_at === 'string'
          ? card.last_reviewed_at
          : card.last_reviewed_at.toISOString()
        ).slice(0, 10)
      : today);
  const elapsedDays = daysBetween(lastDate, today);
  const factor = 19 / 81;
  const r = Math.pow(1 + factor * (elapsedDays / card.stability), -0.5);
  return Math.max(0, Math.min(1, Number(r.toFixed(4))));
}

/**
 * Corbett & Anderson (1995) Bayesian Knowledge Tracing update for procedural syntax/pattern skills.
 * Default parameters: pLearn = 0.25, pGuess = 0.20, pSlip = 0.10.
 */
export function updateBktMastery(
  pPrior: number,
  correct: boolean,
  params: { pLearn?: number; pGuess?: number; pSlip?: number } = {},
): number {
  const prior = Math.max(0.001, Math.min(0.999, pPrior));
  const pLearn = params.pLearn ?? 0.25;
  const pGuess = params.pGuess ?? 0.2;
  const pSlip = params.pSlip ?? 0.1;

  const pGivenObs = correct
    ? (prior * (1 - pSlip)) / (prior * (1 - pSlip) + (1 - prior) * pGuess)
    : (prior * pSlip) / (prior * pSlip + (1 - prior) * (1 - pGuess));

  const pNext = pGivenObs + (1 - pGivenObs) * pLearn;
  return Math.max(0.01, Math.min(0.999, Number(pNext.toFixed(4))));
}

/** Multiplicative mastery for one Quranic token over its core constituent nodes. */
export function computeTokenMastery(coreNodeScores: readonly number[]): number {
  if (coreNodeScores.length === 0) return 0;
  let prod = 1;
  for (const s of coreNodeScores) {
    prod *= Math.max(0, Math.min(1, s));
  }
  return Number(prod.toFixed(4));
}

/** Mean token mastery across an ayah in [0, 1]. */
export function computeAyahCoverage(tokenScores: readonly number[]): number {
  if (tokenScores.length === 0) return 0;
  const sum = tokenScores.reduce((acc, v) => acc + Math.max(0, Math.min(1, v)), 0);
  return Number((sum / tokenScores.length).toFixed(4));
}

/** Maps a word's mastery state into the 4-level Fading Comprehension Lens. */
export function fadingLevelFor(opts: {
  retrievability: number;
  reps: number;
  learningState?: string | null;
}): FadingLevel {
  if (opts.learningState === 'mastered' && opts.retrievability >= 0.85) return 3;
  if (opts.learningState === 'established' || (opts.reps >= 4 && opts.retrievability >= 0.8)) {
    return 2;
  }
  if (
    opts.reps >= 1 ||
    opts.retrievability > 0 ||
    opts.learningState === 'learning' ||
    opts.learningState === 'developing'
  ) {
    return 1;
  }
  return 0;
}
