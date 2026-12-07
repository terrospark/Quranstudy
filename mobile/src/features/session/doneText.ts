import { t } from '../../i18n/store';

/** Wording of the "Portion done" screen. The words live in shared/strings (portionDone.*); read at render time. */
export const doneText = {
  range: (surah: string, from: number, to: number) =>
    from === to ? t('portionDone.rangeOne', { surah, from }) : t('portionDone.range', { surah, from, to }),
  get doneToday() { return t('doneToday'); },
  get firstLesson() { return t('portionDone.firstLesson'); },
  get nextLesson() { return t('portionDone.nextLesson'); },
  lessonLine: (title: string, minutes: number) => t('portionDone.lessonLine', { title, minutes }),
  get recite() { return t('portionDone.recite'); },
  get reciteLine() { return t('portionDone.reciteLine'); },
  get root() { return t('portionDone.root'); },
  rootLine: (letters: string, times: number) => t('portionDone.rootLine', { letters, times }),
};
