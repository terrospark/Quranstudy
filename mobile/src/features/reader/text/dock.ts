import { t } from '../../../i18n/store';

/** Strings for the reader dock kit (dock, rail, "Aa Page" panel, reading options, first-run chooser). Read at render time. */
export const dockText = {
  get toolbar() {
    return t('readerDock.toolbar');
  },
  get pages() {
    return t('unitPages');
  },
  get scroll() {
    return t('readerDock.scroll');
  },
  get pagesHint() {
    return t('readerDock.pagesHint');
  },
  get scrollHint() {
    return t('readerDock.scrollHint');
  },
  get words() {
    return t('wordsHomeTitle');
  },
  get meaning() {
    return t('wordLineMeaning');
  },
  get play() {
    return t('readerDock.play');
  },
  get pause() {
    return t('lessonPause');
  },
  get loading() {
    return t('readerDock.loading');
  },
  get aa() {
    return t('settingsScreen.dockText');
  },
  get page() {
    return t('readerDock.page');
  },
  get pagePanel() {
    return t('readerDock.pagePanel');
  },
  get tajweed() {
    return t('readerChipTajweed');
  },
  get listen() {
    return t('listen');
  },
  get mic() {
    return t('listenScreen.speak');
  },
  /** The mic's short caption when it sits on the bar. */
  get speak() {
    return t('readerDock.speak');
  },
  get panelTitle() {
    return t('readerDock.page');
  },
  get textSize() {
    return t('readerTextSize');
  },
  /** Glyph buttons: the same in every interface language. */
  smaller: 'A−',
  larger: 'A+',
  get smallerLabel() {
    return t('readerSmallerText');
  },
  get largerLabel() {
    return t('readerLargerText');
  },
  get recall() {
    return t('readerChipRecall');
  },
  get autoScroll() {
    return t('readerDock.autoScroll');
  },
  get autoScrollSpeed() {
    return { off: t('translationAudioOff'), slow: t('readerDock.speedSlow'), steady: t('profileSteady'), fast: t('readerDock.speedFast') };
  },
  autoScrollOn: (speed: string) => t('readerDock.autoScrollOn', { speed }),
  get noteRecall() {
    return t('readerDock.noteRecall');
  },
  get noteAutoScroll() {
    return t('readerDock.noteAutoScroll');
  },
  get noteTajweed() {
    return t('readerDock.noteTajweed');
  },
  get noteDefault() {
    return t('readerDock.noteDefault');
  },
  get more() {
    return t('readerDock.more');
  },
  get allSettings() {
    return t('readerDock.allSettings');
  },
  get optionsTitle() {
    return t('readerDock.optionsTitle');
  },
  get close() {
    return t('readerClose');
  },
  get reciter() {
    return t('reciter');
  },
  get translation() {
    return t('readerTranslation');
  },
  get wordScript() {
    return t('readerDock.wordScript');
  },
  get tafsir() {
    return t('tafsirBook');
  },
  get stopAt() {
    return t('readerDock.stopAt');
  },
  get stopAtValue() {
    return { page: t('readerDock.stopAtPage'), surah: t('readerDock.stopAtSurah'), keep: t('reviewKeepGoing') };
  },
  get whilePlaying() {
    return t('readerDock.whilePlaying');
  },
  get dimOn() {
    return t('readerDock.dimOn');
  },
  get dimOff() {
    return t('readerDock.dimOff');
  },
  get downloadTitle() {
    return t('readerDock.downloadTitle');
  },
  get downloadDoneTitle() {
    return t('readerDock.downloadDoneTitle');
  },
  downloadBody: (sizeMb?: number) =>
    sizeMb == null ? t('readerDock.downloadBody') : t('readerDock.downloadBodySize', { sizeMb }),
  downloadingBody: (percent: number) => t('readerDock.downloadingBody', { percent }),
  get downloadDoneBody() {
    return t('readerDock.downloadDoneBody');
  },
  get download() {
    return t('readerDock.download');
  },
  get downloadDone() {
    return t('done');
  },
  get downloadLabel() {
    return t('readerDock.downloadLabel');
  },
  get chooserTitle() {
    return t('readerDock.chooserTitle');
  },
  get chooserBody() {
    return t('readerDock.chooserBody');
  },
  get turnPages() {
    return t('readerDock.turnPages');
  },
  get turnPagesBody() {
    return t('readerDock.turnPagesBody');
  },
  get scrollFreely() {
    return t('readerDock.scrollFreely');
  },
  get scrollFreelyBody() {
    return t('readerDock.scrollFreelyBody');
  },
  get start() {
    return t('startReading');
  },
  get chooserFoot() {
    return t('readerDock.chooserFoot');
  },
};
