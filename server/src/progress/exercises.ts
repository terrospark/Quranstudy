/**
 * QHVLE Phase 3 — exercise generation using ONLY verified data supplied by the
 * caller (spec :233-254, :367, :1400-1409).
 *
 * The generator never invents an Arabic word form, meaning, root, ayah passage,
 * audio URL or example sentence. Every prompt and option is built from
 * `VerifiedLemmaData` injected from the verified `quran_words` / `quran_lemmas`
 * tables; when required data is missing, the generator returns null or an explicit
 * `unavailable` flag (never a fabricated stand-in). Distractors are caller-supplied
 * verified lemmas of the same part of speech.
 */
import { availableExercises, type ExerciseType, type LearningStage } from './learningStages.js';

export interface VerifiedLemmaData {
  lemma: string;
  arabicText: string; // canonical, verified
  gloss: string; // verified translation
  root: string | null; // verified; null when unknown (never invented)
  pos: string;
  location: string; // 'c:v:p', verified word position
  ayahText?: string; // verified QF text, ONLY if caller supplies it
  audioUrl?: string; // verified source only; stub otherwise
}

export interface Exercise {
  type: ExerciseType;
  prompt: string;
  options?: string[];
  answerIndex?: number;
  answer?: string;
  lemma: string;
  location: string;
  audioUnavailable?: boolean; // explicit stub flag (:1409)
  contextUnavailable?: boolean;
  rootUnavailable?: boolean;
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Deterministic MCQ from verified lemma + gloss + same-POS distractors. */
function mcq(
  lemma: VerifiedLemmaData,
  distractors: VerifiedLemmaData[],
  random: () => number,
  direction: 'arabic_to_meaning' | 'meaning_to_arabic',
): Exercise | null {
  const pool = distractors
    .filter((d) => d.lemma !== lemma.lemma && d.pos === lemma.pos && d.gloss)
    .slice(0, 3);
  if (pool.length < 3 || !lemma.gloss) return null; // never fabricate distractors
  const correct = direction === 'arabic_to_meaning' ? lemma.gloss : lemma.arabicText;
  const wrong = pool.map((d) => (direction === 'arabic_to_meaning' ? d.gloss : d.arabicText));
  const options = shuffle([correct, ...wrong], random);
  return {
    type: direction,
    prompt: direction === 'arabic_to_meaning' ? lemma.arabicText : lemma.gloss,
    options,
    answerIndex: options.indexOf(correct),
    lemma: lemma.lemma,
    location: lemma.location,
  };
}

/**
 * Build one exercise from verified data. Returns null when required verified data is
 * missing, and NEVER synthesizes content (:367, :1409).
 */
export function generateExercise(
  lemma: VerifiedLemmaData,
  type: ExerciseType,
  distractors: VerifiedLemmaData[],
  random: () => number = Math.random,
): Exercise | null {
  switch (type) {
    case 'arabic_to_meaning':
    case 'meaning_to_arabic':
      return mcq(lemma, distractors, random, type);
    case 'fill_meaning':
      if (!lemma.gloss) return null;
      return {
        type,
        prompt: lemma.arabicText,
        answer: lemma.gloss,
        lemma: lemma.lemma,
        location: lemma.location,
      };
    case 'root_identification':
      // A same root does NOT imply the same meaning (:1408); we only ever ask for
      // the verified root and stub when it is unknown.
      if (!lemma.root) {
        return {
          type,
          prompt: lemma.arabicText,
          lemma: lemma.lemma,
          location: lemma.location,
          rootUnavailable: true,
        };
      }
      return {
        type,
        prompt: lemma.arabicText,
        answer: lemma.root,
        lemma: lemma.lemma,
        location: lemma.location,
      };
    case 'listen_identify':
      // No verified per-word audio exists; QF recitation is per-ayah only.
      return {
        type,
        prompt: lemma.arabicText,
        lemma: lemma.lemma,
        location: lemma.location,
        audioUnavailable: !lemma.audioUrl,
      };
    case 'word_in_ayah':
      // Require a verified ayah passage; never create an artificial example sentence (:367).
      if (!lemma.ayahText) {
        return {
          type,
          prompt: lemma.arabicText,
          lemma: lemma.lemma,
          location: lemma.location,
          contextUnavailable: true,
        };
      }
      return {
        type,
        prompt: lemma.ayahText,
        answer: lemma.gloss,
        lemma: lemma.lemma,
        location: lemma.location,
      };
    default:
      return null;
  }
}

/** Choose an unlocked exercise type for the stage, or null if the stage has none. */
export function exerciseForStage(
  stage: LearningStage,
  correctReviews: number,
  random: () => number = Math.random,
): ExerciseType | null {
  const allowed = availableExercises(stage, correctReviews);
  if (allowed.length === 0) return null;
  return allowed[Math.floor(random() * allowed.length)]!;
}
