/** What decides whether Today offers the look and display choices that sign-up no longer asks. */
export interface MakeItYoursState {
  /** The welcome was answered on this phone, so this is a new start. */
  fresh: boolean;
  /** The card was closed with Done. */
  lookDismissed: boolean;
  /** A child's phone is set up by the parent. */
  isChild: boolean;
  /** The active Learner's Daily Portion is finished today. */
  dayCompleted: boolean;
  /** There is an active Learner. A guest has none, so no day to wait for. Defaults to true. */
  hasLearner?: boolean;
}

/** A signed-in Learner sees it after the first finished day; a guest has no portion to finish, so sees it at once. */
export const showMakeItYours = (s: MakeItYoursState): boolean =>
  s.fresh && !s.lookDismissed && !s.isChild && (s.hasLearner === false || s.dayCompleted);
