import { createEmptyCard, fsrs, Rating, State, type Card, type Grade } from 'ts-fsrs';

import { getActiveAlgorithmConfig, schedulerVersionNumber } from './algorithmConfigStore.js';

/**
 * Integer snapshot stored with every FSRS card so a config version change can be
 * detected. Derived from the active config's pinned scheduler version (spec §22).
 * Kept as a getter-backed function so late config loads are reflected.
 */
export const SCHEDULER_VERSION = 1;
export function currentSchedulerVersion(): number {
  return schedulerVersionNumber(getActiveAlgorithmConfig());
}

export type WordRating = 'again' | 'hard' | 'good' | 'easy';
export type StoredWordCard = {
  stability: number | null;
  difficulty: number | null;
  fsrs_state: number | null;
  scheduled_days: number | null;
  reps: number;
  lapses: number;
  last_reviewed_at: Date | string | null;
  /** The learner's local review date. Preferred over `last_reviewed_at`, whose UTC date can differ. */
  last_reviewed_on?: string | null;
  due_on: string | null;
};

export type WordSchedule = {
  stability: number;
  difficulty: number;
  fsrs_state: number;
  scheduled_days: number;
  reps: number;
  lapses: number;
  last_rating: number;
  due_on: string;
  state: 'learning' | 'mastered';
};

export type WordRatingIntervals = Record<WordRating, string>;

const ratingValues: Record<WordRating, Grade> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
};

const ratingNumbers: Record<WordRating, number> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
};

const stateValues = [State.New, State.Learning, State.Review, State.Relearning] as const;

function utcDate(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

/**
 * The calendar date of the previous review, in the learner's own time zone.
 *
 * `last_reviewed_on` is written by the review path as the learner-local date. Older rows
 * only have `last_reviewed_at`, so fall back to its UTC date (the previous behaviour) and
 * never let a stored date run past `today`.
 */
function previousReviewDate(card: StoredWordCard, today: string): string {
  const stored =
    card.last_reviewed_on ??
    (card.last_reviewed_at ? new Date(card.last_reviewed_at).toISOString().slice(0, 10) : today);
  return stored > today ? today : stored;
}

function cardFromStored(card: StoredWordCard, today: string): Card {
  if (
    card.fsrs_state === null ||
    card.stability === null ||
    card.difficulty === null ||
    card.fsrs_state < State.New ||
    card.fsrs_state > State.Relearning
  ) {
    return createEmptyCard(utcDate(today));
  }
  const lastReview = utcDate(previousReviewDate(card, today));
  return {
    due: utcDate(card.due_on ?? today),
    stability: Number(card.stability),
    difficulty: Number(card.difficulty),
    elapsed_days: 0,
    scheduled_days: card.scheduled_days ?? 0,
    learning_steps: 0,
    reps: card.reps,
    lapses: card.lapses,
    state: stateValues[card.fsrs_state]!,
    last_review: lastReview,
  };
}

/** Pure FSRS-6 transition using ts-fsrs defaults and the supplied learner-local calendar date. */
export function scheduleWordReview(
  previous: StoredWordCard | null,
  rating: WordRating,
  today: string,
): WordSchedule {
  const reviewDate = utcDate(today);
  const old = previous ?? {
    stability: null,
    difficulty: null,
    fsrs_state: null,
    scheduled_days: null,
    reps: 0,
    lapses: 0,
    last_reviewed_at: null,
    last_reviewed_on: null,
    due_on: null,
  };
  const result = fsrs().next(cardFromStored(old, today), reviewDate, ratingValues[rating]);
  const dueOn = result.card.due.toISOString().slice(0, 10);
  const mastered = result.card.state === State.Review && result.card.stability >= 21;
  return {
    stability: result.card.stability,
    difficulty: result.card.difficulty,
    fsrs_state: result.card.state,
    scheduled_days: result.card.scheduled_days,
    reps: result.card.reps,
    lapses: result.card.lapses,
    last_rating: ratingNumbers[rating],
    due_on: dueOn,
    state: mastered ? 'mastered' : 'learning',
  };
}

/** Preview each rating from the same stored card state used by scheduleWordReview. */
export function previewWordIntervals(
  previous: StoredWordCard | null,
  today: string,
): WordRatingIntervals {
  const now = utcDate(today);
  const schedules = fsrs().repeat(
    cardFromStored(
      previous ?? {
        stability: null,
        difficulty: null,
        fsrs_state: null,
        scheduled_days: null,
        reps: 0,
        lapses: 0,
        last_reviewed_at: null,
        last_reviewed_on: null,
        due_on: null,
      },
      today,
    ),
    now,
  );
  const intervalLabel = (due: Date) => {
    const minutes = Math.max(1, Math.round((due.getTime() - now.getTime()) / 60_000));
    if (minutes < 60) return `${minutes}m`;
    const days = Math.max(1, Math.round(minutes / 1_440));
    if (days < 30) return `${days}d`;
    const months = Math.max(1, Math.round(days / 30));
    if (months < 12) return `${months}mo`;
    return `${Math.max(1, Math.round(months / 12))}y`;
  };
  return {
    again: intervalLabel(schedules[Rating.Again].card.due),
    hard: intervalLabel(schedules[Rating.Hard].card.due),
    good: intervalLabel(schedules[Rating.Good].card.due),
    easy: intervalLabel(schedules[Rating.Easy].card.due),
  };
}
