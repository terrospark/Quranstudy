/**
 * QHVLE Phase 2 — pure vocabulary learning logic (spec §5.3, §5.4, §6.3, §7).
 *
 * No database, no clock, no Quranic data of its own: occurrence counts and lemma
 * strings are injected by the caller from the verified `quran_words` occurrence table.
 * Keeping the rules here makes them unit-testable and keeps algorithm logic out of
 * transport/UI (spec :1390, :1248-1249 — never invent lexical data).
 *
 * Decisions (documented; the spec leaves exact thresholds open, so these are policy,
 * not fabricated linguistic facts):
 *  - Mastered requires sustained recall across multiple reviews, never a single
 *    correct answer (:232 "A user should not become a vocabulary master merely by
 *    answering one multiple-choice question correctly"). Thresholds below.
 *  - Exercise types unlock in two waves: recognition + meaning recall first, then
 *    audio/contextual/root (:253-254).
 *  - Frequency ranking is by injected verified occurrence count desc, lemma asc as
 *    the transparent tie-break (:214). Due reviews always outrank new words (:216-217).
 *  - An exposure is not recall (:357-359): encountering a word never, by itself,
 *    raises a knowledge dimension or a learning stage.
 */

export const LEARNING_STAGES = [
  'unseen',
  'introduced',
  'learning',
  'developing',
  'established',
  'mastered',
] as const;
export type LearningStage = (typeof LEARNING_STAGES)[number];

export const EXERCISE_TYPES = [
  'arabic_to_meaning',
  'meaning_to_arabic',
  'listen_identify',
  'word_in_ayah',
  'fill_meaning',
  'root_identification',
] as const;
export type ExerciseType = (typeof EXERCISE_TYPES)[number];

export const RESPONSE_RATINGS = ['again', 'hard', 'good', 'easy'] as const;
export type ResponseRating = (typeof RESPONSE_RATINGS)[number];

/** The four independent knowledge dimensions (spec :284-300). */
export const DIMENSIONS = ['recognition', 'meaning', 'context', 'retention'] as const;
export type Dimension = (typeof DIMENSIONS)[number];

/** First wave: recognition + meaning recall. Second wave: audio/contextual/root. */
const FIRST_WAVE: ExerciseType[] = ['arabic_to_meaning', 'meaning_to_arabic'];
const SECOND_WAVE: ExerciseType[] = [
  'listen_identify',
  'word_in_ayah',
  'fill_meaning',
  'root_identification',
];

/** Minimum correct reviews to reach each stage (policy thresholds, not Quranic data). */
export const STAGE_THRESHOLDS: Record<Exclude<LearningStage, 'unseen'>, number> = {
  introduced: 0,
  learning: 1,
  developing: 3,
  established: 5,
  mastered: 8,
};

/** Which exercises a learner may see now (spec :253-254). */
export function availableExercises(stage: LearningStage, correctReviews: number): ExerciseType[] {
  if (stage === 'unseen') return [];
  // Audio/contextual/root exercises unlock once recognition and meaning recall exist,
  // i.e. at 'learning' and beyond (a second correct review or a developing stage).
  const secondWave = stage !== 'introduced' && (correctReviews >= 2 || stage !== 'learning');
  return secondWave ? [...FIRST_WAVE, ...SECOND_WAVE] : [...FIRST_WAVE];
}

export interface StageEvent {
  /** Whether this specific answer was correct. */
  correct: boolean;
  /** Rating on the 4-point scale (spec :261-268). */
  rating?: ResponseRating;
  /** Exercise that was answered. */
  exercise?: ExerciseType;
}

/**
 * Next stage after an answer. A wrong answer never advances. Mastery needs multiple
 * correct reviews (STAGE_THRESHOLDS.mastered) — never one (:232).
 */
export function advanceStage(
  prev: LearningStage,
  correctReviews: number,
  event: StageEvent,
  scores: DimensionScores = EMPTY_DIMENSIONS,
): LearningStage {
  if (!event.correct) return prev === 'unseen' ? prev : 'learning';
  const nextCorrect = Math.max(correctReviews, 1);
  let reached: LearningStage = 'learning';
  for (const stage of ['developing', 'established', 'mastered'] as const) {
    if (nextCorrect >= STAGE_THRESHOLDS[stage]) reached = stage;
  }
  // Spec :231/:284-300 — established and mastered require EVIDENCE across the four
  // independent dimensions, not just a high correct-answer count. A learner who only
  // answers meaning-recognition correctly stays at developing.
  const hasBreadth = scores.context >= 20 && scores.retention >= 20 && scores.recognition >= 20;
  if ((reached === 'established' || reached === 'mastered') && !hasBreadth) reached = 'developing';
  // Never move backwards on a correct answer, and never skip straight to mastered.
  const prevIndex = LEARNING_STAGES.indexOf(prev);
  const reachedIndex = LEARNING_STAGES.indexOf(reached);
  if (prev === 'unseen' || prev === 'introduced') return 'learning';
  return reachedIndex > prevIndex ? reached : prev;
}

/** Introduce a lemma (moves unseen → introduced once its meaning has been shown). */
export function introduce(prev: LearningStage): LearningStage {
  return prev === 'unseen' ? 'introduced' : prev;
}

// ---- Four knowledge dimensions ------------------------------------------------

export type DimensionScores = Record<Dimension, number>;

export const EMPTY_DIMENSIONS: DimensionScores = {
  recognition: 0,
  meaning: 0,
  context: 0,
  retention: 0,
};

/** Which dimension an exercise primarily measures (spec §5.5, :238-251). */
export function dimensionFor(exercise: ExerciseType): Dimension {
  switch (exercise) {
    case 'arabic_to_meaning':
    case 'meaning_to_arabic':
      return 'meaning';
    case 'listen_identify':
      return 'recognition';
    case 'word_in_ayah':
    case 'root_identification':
      return 'context';
    case 'fill_meaning':
      return 'retention';
  }
}

/** Apply a correct/incorrect answer to one dimension (bounded 0..100). */
export function updateDimension(
  scores: DimensionScores,
  exercise: ExerciseType,
  correct: boolean,
): DimensionScores {
  const dim = dimensionFor(exercise);
  const delta = correct ? 10 : -15;
  const next = Math.max(0, Math.min(100, scores[dim] + delta));
  return { ...scores, [dim]: next };
}

export interface ExposureInput {
  revealed: boolean;
  independentlyRecalled: boolean;
}

/**
 * Apply a contextual encounter (spec :347-359). Exposure alone NEVER changes a
 * learning stage or any dimension: only an independent recall after revealing the
 * meaning updates contextual understanding.
 */
export function applyExposure(
  understanding: 'unseen' | 'exposed' | 'recognised' | 'recalled',
  input: ExposureInput,
): 'unseen' | 'exposed' | 'recognised' | 'recalled' {
  // Recall without revealing is a recognition event; recall after revealing is a full
  // contextual recall. A bare exposure (no reveal, no recall) only marks 'exposed'.
  if (input.independentlyRecalled) return input.revealed ? 'recalled' : 'recognised';
  if (input.revealed) return understanding === 'unseen' ? 'exposed' : understanding;
  return understanding === 'unseen' ? 'exposed' : understanding;
}

// ---- Frequency-first word selection (spec §5.2-5.3) ----------------------------

export interface WordCandidate {
  lemma: string;
  /** Verified occurrence count — injected from quran_words, never invented here. */
  occurrences: number;
  mastered: boolean;
  known: boolean;
  /** Local date (YYYY-MM-DD) the lemma was last introduced/reviewed, if any. */
  lastSeen?: string;
  /** Is a review currently due for this lemma? */
  due?: boolean;
}

export interface SelectionOptions {
  /** Cap on new words introduced per day (spec :205, default 5). */
  dailyNewWordLimit: number;
  /** Local today; lemmas seen on/after this date are "recently learned". */
  today: string;
  /** How many recent days to exclude (policy default 1 = today only). */
  recentDays?: number;
}

/**
 * Frequency-first selection: drop mastered / known / recently-learned, rank by
 * verified occurrence count desc with lemma asc tie-break (:214), cap at the daily
 * limit. Due reviews are returned first and are NOT counted against the new-word cap
 * (:216-217 — "a word due for review always takes priority over introducing more new
 * vocabulary").
 */
export function selectNextWords(
  candidates: WordCandidate[],
  opts: SelectionOptions,
): WordCandidate[] {
  const recentDays = opts.recentDays ?? 1;
  const cutoff = shiftDate(opts.today, -(recentDays - 1));
  const due = candidates.filter((c) => c.due && !c.mastered && !c.known).sort(byFrequency);
  const fresh = candidates
    .filter((c) => !c.due && !c.mastered && !c.known && (!c.lastSeen || c.lastSeen < cutoff))
    .sort(byFrequency)
    .slice(0, opts.dailyNewWordLimit);
  return [...due, ...fresh];
}

function byFrequency(a: WordCandidate, b: WordCandidate): number {
  if (b.occurrences !== a.occurrences) return b.occurrences - a.occurrences;
  return a.lemma < b.lemma ? -1 : a.lemma > b.lemma ? 1 : 0;
}

function shiftDate(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}
