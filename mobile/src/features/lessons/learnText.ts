import { copy } from '../../copy';
import { t } from '../../i18n/store';

/**
 * Wording for the Learn and Lesson screens. The words live in shared/strings (learnScreen.*), so
 * every read follows the current Interface Language: read at render time, never at module load.
 */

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

/** The lit page of Al-Fātiḥah at the top of the Learn tab. */
export const litText = {
  get pageLabel() {
    return t('learnScreen.pageLabel');
  },
  get hintKnown() {
    return t('learnScreen.hintKnown');
  },
  get hintNeutral() {
    return t('learnScreen.hintNeutral');
  },
  get wordKnown() {
    return t('learnScreen.wordKnown');
  },
  get wordNext() {
    return t('learnScreen.wordNext');
  },
  wordLater: (number: number, title: string) => t('learnScreen.wordLater', { number, title }),
  get wordUnplanned() {
    return t('learnScreen.wordUnplanned');
  },
  wordsKnown: (known: number, total: number) => t('learnScreen.wordsKnown', { known, total }),
  get wholePath() {
    return t('learnScreen.wholePath');
  },
  get pageUnavailable() {
    return t('learnScreen.pageUnavailable');
  },
  barLabel: (done: number, total: number) => t('learnScreen.barLabel', { done, total }),
};
