import { copy } from '../../copy';
import { STUDY_SHOWS, studyShowOf, studyShowSettings, useReaderSettings, type StudyShow } from './readerSettings';

/** What a show step is called: the pill's word, a sentence saying what it puts on screen, and the pill's spoken label. */
export function studyShowText(show: StudyShow, s: { showTranslation: boolean; showWordMeanings: boolean }) {
  if (show === 'meaning') return { label: copy.wordLineMeaning, hint: copy.studyShowHintMeaning, a11y: copy.studyShowLabelMeaning };
  if (show === 'translit') {
    return s.showTranslation
      ? { label: copy.studyShowTranslit, hint: copy.studyShowHintTranslit, a11y: copy.studyShowLabelTranslit }
      : { label: copy.studyShowTranslit, hint: copy.studyShowHintTranslitOnly, a11y: copy.studyShowLabelTranslitOnly };
  }
  return s.showWordMeanings
    ? { label: copy.studyShowArabic, hint: copy.studyShowHintArabicGloss, a11y: copy.studyShowLabelArabicGloss }
    : { label: copy.studyShowArabic, hint: copy.studyShowHintArabic, a11y: copy.studyShowLabelArabic };
}

/** The step on screen now, and how to move to the next one. */
export function useStudyShow() {
  const show = useReaderSettings((s) => studyShowOf(s));
  const showTranslation = useReaderSettings((s) => s.showTranslation);
  const showWordMeanings = useReaderSettings((s) => s.showWordMeanings);
  return {
    show,
    text: studyShowText(show, { showTranslation, showWordMeanings }),
    next: () => useReaderSettings.getState().setStudyShow(STUDY_SHOWS[(STUDY_SHOWS.indexOf(show) + 1) % STUDY_SHOWS.length]),
  };
}

/** The steps not on screen, as menu rows that say what each one would show. */
export function otherStudyShows(show: StudyShow): { title: string; run: () => void }[] {
  return STUDY_SHOWS.filter((step) => step !== show).map((step) => {
    const after = studyShowSettings(step);
    return {
      title: studyShowText(step, { ...after, showWordMeanings: after.showWordMeanings ?? false }).hint,
      run: () => useReaderSettings.getState().setStudyShow(step),
    };
  });
}

/** Whether tajweed is colouring the words, so its key is worth offering. */
export function useTajweedKey(): boolean {
  const script = useReaderSettings((s) => s.script);
  return useReaderSettings((s) => s.tajweed) && (script === 'uthmani' || script === 'naskh');
}
