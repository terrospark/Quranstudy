import { copy } from '../../copy';
import { t } from '../../i18n/store';

/**
 * Wording for the Learn and Lesson screens. The words live in shared/strings (learnScreen.*), so
 * every read follows the current Interface Language: read at render time, never at module load.
 */

/** Under a stage's title: "Stage 1, ~50% Quran coverage", or just "Stage 1" without a coverage label. */
export const stageLine = (n: number, coverage: string | null) =>
  coverage ? t('learnScreen.stageLine', { stage: copy.stageNumber(n), coverage }) : copy.stageNumber(n);

/** The next-lesson card's first line: "Start here, 4 minutes". */
export const nextLessonLine = (lead: string, minutes: number | null) =>
  minutes ? t('learnScreen.nextLessonLine', { lead, minutes: copy.lessonMinutes(minutes) }) : lead;

export const learnText = {
  /** The three parts of a lesson, as the bar at the top of a lesson names them. */
  get lessonPhaseLearn() {
    return t('tabLearn');
  },
  get lessonPhasePractice() {
    return t('learnScreen.phasePractice');
  },
  get lessonPhaseRead() {
    return t('tabRead');
  },
  /** The round back button in a lesson's bottom dock. */
  get lessonBackOneStep() {
    return t('learnScreen.backOneStep');
  },
};
