/** The saved place in one Ayah Lesson, per Learner and ayah ("auto" for the engine's own pick). */
export function lessonCheckpointKey(learnerId: string, verseKey: string | null | undefined): string {
  return `${learnerId}:${verseKey ?? 'auto'}`;
}
