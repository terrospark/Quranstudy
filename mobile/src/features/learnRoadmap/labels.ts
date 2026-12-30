/**
 * English-only labels for the roadmap screens. TEMPORARY: the Interface Language strings in
 * shared/strings must carry every key in en, ar and ha, and the Arabic and Hausa wording needs a
 * human check first (plan Q3). Move these into shared/strings once that is done.
 */
export const ROADMAP_LABELS = {
  title: 'General Arabic roadmap',
  noLearner: 'Choose a Learner to see their progress.',
  levelName: (n: number) => `Level ${n}`,
  unitsDone: (done: number, total: number) => `${done} of ${total} units done`,
  notWritten: 'Not written yet',
  open: 'Open',
  done: 'Done',
  markedDone: 'Done',
  finish: 'Finish this unit',
  back: 'Back',
  openRoadmap: 'General Arabic roadmap',
  openRoadmapHint: 'Six levels, taught from the first letters. English labels for now.',
} as const;
