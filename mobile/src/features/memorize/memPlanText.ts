import { t } from '../../i18n/store';

/**
 * Wording for the memorizing plan page (/hifz) and its target form. The words live in
 * shared/strings (memPlan.*), so every read follows the current Interface Language.
 */
export const memPlanText = {
  get memPlanTitle() {
    return t('memPlan.title');
  },
  get memPlanSubtitle() {
    return t('memorizeRowSubtitle');
  },
  get backToMemorize() {
    return t('memPlan.backToMemorize');
  },
  get gridHint() {
    return t('ayahGridHint');
  },
  get skyCaption() {
    return t('memPlan.skyCaption');
  },
  get previousJuz() {
    return t('memPlan.previousJuz');
  },
  get nextJuz() {
    return t('memPlan.nextJuz');
  },
  get earlierFirstSurah() {
    return t('memPlan.earlierFirstSurah');
  },
  get laterFirstSurah() {
    return t('memPlan.laterFirstSurah');
  },
  get earlierLastSurah() {
    return t('memPlan.earlierLastSurah');
  },
  get laterLastSurah() {
    return t('memPlan.laterLastSurah');
  },
  ayatCount: (n: number) => ayatCount(n),
};

/** "148 ayat": the size of a juz, shown beside it in the stepper. */
export const ayatCount = (n: number) => t('memPlan.ayatCount', { n });
