import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** Where a read-back stood when the Learner left it (H9): the next word, tiles used and slips. */
export interface ReadBackProgress {
  /** The slot keys it was made for; progress for a different set of meanings is dropped. */
  signature: string;
  filled: number;
  used: Record<string, number>;
  slips: number;
}

/** Where an Ayah Lesson stood when the Learner left it: the step, the check and its answers. */
export interface LessonCheckpoint {
  /** The lesson it was made for (target word and ayah); a different lesson starts afresh. */
  signature: string;
  /** 'look' only in checkpoints saved before the Look step was removed (ADR 0018). */
  beat: 'encounter' | 'drill' | 'unlock' | 'readBack' | 'look';
  drillIdx: number;
  results: { location: string; correct: boolean }[];
  /** Missed words still to be asked again, by location. Missing in checkpoints saved before that step. */
  pending?: string[];
  malamIdx: number;
  savedAt: number;
}

/** A checkpoint older than this is dropped: a lesson left for a week starts again. */
export const CHECKPOINT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

interface Store {
  readBacks: Record<string, ReadBackProgress>;
  checkpoints: Record<string, LessonCheckpoint>;
  save: (key: string, progress: ReadBackProgress) => void;
  clear: (key: string) => void;
  saveCheckpoint: (key: string, checkpoint: LessonCheckpoint) => void;
  clearCheckpoint: (key: string) => void;
}

function without<T>(record: Record<string, T>, key: string): Record<string, T> {
  const { [key]: _gone, ...rest } = record;
  return rest;
}

/**
 * Kept on the device across app restarts (H9), so a lesson left half way is picked up where it
 * stood. It holds no Quran text, only steps, counts, word locations and gloss keys, and it is never
 * sent anywhere. Keys carry the Learner id, so two children on one phone never share a lesson.
 */
export const useLessonProgress = create<Store>()(
  persist(
    (set) => ({
      readBacks: {},
      checkpoints: {},
      save: (key, progress) => set((s) => ({ readBacks: { ...s.readBacks, [key]: progress } })),
      clear: (key) => set((s) => (key in s.readBacks ? { readBacks: without(s.readBacks, key) } : s)),
      saveCheckpoint: (key, checkpoint) => set((s) => ({ checkpoints: { ...s.checkpoints, [key]: checkpoint } })),
      clearCheckpoint: (key) => set((s) => (key in s.checkpoints ? { checkpoints: without(s.checkpoints, key) } : s)),
    }),
    {
      name: 'jariya.lessonProgress',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ readBacks: s.readBacks, checkpoints: s.checkpoints }),
    },
  ),
);

/** The words answered wrong the first time, in the order they were asked. */
export const missedOf = (results: readonly { location: string; correct: boolean }[]): string[] =>
  results.filter((r) => !r.correct).map((r) => r.location);

/** The saved checkpoint for `key` if it was made for this lesson and is still fresh. */
export function freshCheckpoint(
  saved: LessonCheckpoint | undefined,
  signature: string,
  now = Date.now(),
): LessonCheckpoint | undefined {
  if (!saved || saved.signature !== signature) return undefined;
  if (now - saved.savedAt > CHECKPOINT_TTL_MS) return undefined;
  return saved;
}

/**
 * Where a saved lesson picks up. A check answered before leaving is never graded again (each word
 * is graded once), but words that were missed are still asked once more. A step that no longer
 * exists (a check with fewer questions, an ayah too long to read back, the removed Look step)
 * resumes at the Malam.
 */
export function resumeStep(
  saved: LessonCheckpoint,
  questionCount: number,
  hasReadBack: boolean,
): { beat: Exclude<LessonCheckpoint['beat'], 'look'>; drillIdx: number; pending?: string[] } {
  const next = Math.max(saved.drillIdx, saved.results.length);
  const { beat } = saved;
  if (beat === 'drill' && questionCount > 0 && saved.results.length >= questionCount) {
    const pending = saved.pending ?? missedOf(saved.results);
    if (pending.length > 0) return { beat, drillIdx: questionCount - 1, pending };
  }
  const gone = beat === 'look' || (beat === 'drill' && next >= questionCount) || (beat === 'readBack' && !hasReadBack);
  return { beat: gone ? 'unlock' : beat, drillIdx: Math.min(next, Math.max(0, questionCount - 1)) };
}
