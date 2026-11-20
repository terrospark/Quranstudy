/**
 * QHVLE Phase 3 — tie the FSRS card, the four dimensions and the learning stage
 * together for one vocabulary review (spec :281-283, :297-300, :904-905).
 *
 * Pure logic: no DB, clock or Quranic data. The next interval ALWAYS comes from
 * the FSRS scheduler (scheduleWordReview); the backend, never the client, computes
 * it (:904-905). One primary card assesses meaning recall; contextual understanding
 * is tracked as a dimension, not a second card (:299-300).
 */
import { scheduleWordReview, type StoredWordCard, type WordSchedule } from './fsrs.js';
import {
  advanceStage,
  updateDimension,
  type DimensionScores,
  type ExerciseType,
  type LearningStage,
  type ResponseRating,
} from './learningStages.js';

/** The 4-point rating maps to a boolean used for the dimension/stage update. */
export function ratingToCorrect(rating: ResponseRating): boolean {
  return rating !== 'again';
}

export interface ReviewInput {
  rating: ResponseRating;
  exercise: ExerciseType;
  previous: StoredWordCard | null;
  dimensions: DimensionScores;
  stage: LearningStage;
  correctReviews: number;
  today: string; // learner-local date from resolveToday
}

export interface ReviewOutcome {
  schedule: WordSchedule;
  dimensions: DimensionScores;
  stage: LearningStage;
  correctReviews: number;
  correct: boolean;
}

export function applyReview(input: ReviewInput): ReviewOutcome {
  const correct = ratingToCorrect(input.rating);
  // The next interval is ALWAYS the FSRS result — never a client-supplied interval.
  const schedule = scheduleWordReview(input.previous, input.rating, input.today);
  // updateDimension already maps each exercise type to its primary knowledge dimension
  // (learningStages.ts:119-133), so we never duplicate that policy here.
  const dimensions = updateDimension(input.dimensions, input.exercise, correct);
  const correctReviews = input.correctReviews + (correct ? 1 : 0);
  const stage = advanceStage(
    input.stage,
    correctReviews,
    { correct, rating: input.rating, exercise: input.exercise },
    dimensions,
  );
  return { schedule, dimensions, stage, correctReviews, correct };
}
