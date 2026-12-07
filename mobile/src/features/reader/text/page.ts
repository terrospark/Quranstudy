import { t } from '../../../i18n/store';

/** Strings for the Mushaf page: frame footer, papers, the per-page error state and the Meaning ribbon. Read at render time. */
export const pageText = {
  juzHizb: (juz: number, hizb: number) => t('readerPage.juzHizb', { juz, hizb }),
  get swipeToTurn() {
    return t('readerPage.swipeToTurn');
  },
  pageLabel: (page: number) => t('readerPage.pageLabel', { page }),
  get matchApp() {
    return t('readerPage.matchApp');
  },
  get matchAppDescription() {
    return t('readerPage.matchAppDescription');
  },
  errorTitle: (page: number) => t('readerPage.errorTitle', { page }),
  get errorBody() {
    return t('readerPage.errorBody');
  },
  get tryAgain() {
    return t('retry');
  },
  get downloadMushaf() {
    return t('readerPage.downloadMushaf');
  },
  get ribbon() {
    return t('readerPage.ribbon');
  },
  get show() {
    return { meaning: t('wordLineMeaning'), translit: t('readerPage.showTranslit'), arabic: t('readerPage.showArabic') };
  },
  get showLabel() {
    return { meaning: t('readerPage.showingMeaning'), translit: t('readerPage.showingTranslit'), arabic: t('readerPage.showingArabic') };
  },
  changeShown: (state: string) => t('readerPage.changeShown', { state }),
  get previousAyah() {
    return t('listenPrevious');
  },
  get nextAyah() {
    return t('listenNext');
  },
  get close() {
    return t('readerPage.close');
  },
  get changeTranslation() {
    return t('readerPage.changeTranslation');
  },
  get noTranslation() {
    return t('readerPage.noTranslation');
  },
  get loading() {
    return t('readLoading');
  },
  get wordByWord() {
    return t('readerLayoutWordByWord');
  },
  get tafsir() {
    return t('tafsir');
  },
  get fromHere() {
    return t('readerPage.fromHere');
  },
  get fromHereLabel() {
    return t('readerPage.fromHereLabel');
  },
  get more() {
    return t('readerPage.more');
  },
  wordLabel: (meaning: string, translit: string) => (translit ? t('readerPage.wordLabel', { meaning, translit }) : meaning),
};
