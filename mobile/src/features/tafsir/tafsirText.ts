import type { TafsirLevel } from '../../api/tafsir';
import type { MessageKey } from '../../i18n/generated/catalog';
import { t } from '../../i18n/store';

/** Wording of the tafsir screen. The words live in shared/strings (tafsirScreen.*); read at render time. */
export const tafsirText = {
  get title() {
    return t('tafsir');
  },
  get close() {
    return t('tafsirScreen.close');
  },
  chooseAnother: (place: string) => t('tafsirScreen.chooseAnother', { place }),
  staysHere: (place: string) => t('tafsirScreen.staysHere', { place }),
  get readingStyle() {
    return t('tafsirScreen.readingStyle');
  },
  get fullScreen() {
    return t('tafsirScreen.fullScreen');
  },
  get leaveFullScreen() {
    return t('tafsirScreen.leaveFullScreen');
  },
  get hideAyah() {
    return t('tafsirScreen.hideAyah');
  },
  get showAyah() {
    return t('tafsirScreen.showAyah');
  },
  get depths(): Record<TafsirLevel, string> {
    return { simple: t('tafsirSimple'), moderate: t('tafsirScreen.depthModerate'), detailed: t('tafsirScreen.depthDetailed') };
  },
  get levelLine(): Record<TafsirLevel, string> {
    return { simple: t('tafsirScreen.levelSimple'), moderate: t('tafsirScreen.levelModerate'), detailed: t('tafsirScreen.levelDetailed') };
  },
  get language() {
    return t('tafsirScreen.language');
  },
  /** Language codes on the switch: the same in every interface language. */
  english: 'EN',
  arabic: 'ع',
  get englishTafsir() {
    return t('tafsirScreen.englishTafsir');
  },
  get arabicTafsir() {
    return t('tafsirScreen.arabicTafsir');
  },
  partOf: (part: number, total: number) => t('tafsirScreen.partOf', { part, total }),
  part: (part: number) => t('tafsirScreen.part', { part }),
  explainsTogether: (span: string) => t('tafsirScreen.explainsTogether', { span }),
  spanTo: (first: string, last: string) => t('tafsirScreen.spanTo', { first, last }),
  spanAnd: (first: string, last: string) => t('tafsirScreen.spanAnd', { first, last }),
  get continueReading() {
    return t('continueReading');
  },
  stoppedAt: (part: number, total: number, heading: string) => t('tafsirScreen.stoppedAt', { part, total, heading }),
  get continue() {
    return t('firstRunContinue');
  },
  get dismiss() {
    return t('tafsirScreen.dismiss');
  },
  get previousPart() {
    return t('tafsirScreen.previousPart');
  },
  get nextPart() {
    return t('tafsirScreen.nextPart');
  },
  nextHeading: (heading: string) => t('tafsirScreen.nextHeading', { heading }),
  backToPage: (ref: string) => t('tafsirScreen.backToPage', { ref }),
  get loading() {
    return t('tafsirScreen.loading');
  },
  get errorTitle() {
    return t('tafsirScreen.errorTitle');
  },
  errorBody: (book: string) => t('tafsirScreen.errorBody', { book }),
  get tryAgain() {
    return t('retry');
  },
  get emptyTitle() {
    return t('tafsirScreen.emptyTitle');
  },
  emptyBody: (book: string, ref: string) => t('tafsirScreen.emptyBody', { book, ref }),
  tryLevel: (level: string) => t('tafsirScreen.tryLevel', { level }),
  get resume() {
    return t('tafsirScreen.resume');
  },
  get pause() {
    return t('pause');
  },
  get nothingToRead() {
    return t('tafsirScreen.nothingToRead');
  },
  get passageActions() {
    return t('tafsirScreen.passageActions');
  },
  get copy() {
    return t('tafsirScreen.copy');
  },
  get share() {
    return t('freeroamShare');
  },
  get done() {
    return t('done');
  },
  copied: (book: string, ref: string) => t('tafsirScreen.copied', { book, ref }),
  get wordMeaning() {
    return t('tafsirScreen.wordMeaning');
  },
  meaningOf: (term: string) => t('tafsirScreen.meaningOf', { term }),
  termLabel: (term: string) => t('tafsirScreen.termLabel', { term }),
  get notARuling() {
    return t('tafsirScreen.notARuling');
  },
  get closeWordMeaning() {
    return t('tafsirScreen.closeWordMeaning');
  },
  get closeSheet() {
    return t('readerClose');
  },
  get textSize() {
    return t('readerTextSize');
  },
  get sizes(): readonly string[] {
    return [0, 1, 2, 3].map((i) => t(`tafsirScreen.sizes.${i}` as MessageKey));
  },
  get smaller() {
    return t('readerSmallerText');
  },
  get larger() {
    return t('readerLargerText');
  },
  get lineSpacing() {
    return t('tafsirScreen.lineSpacing');
  },
  get compact() {
    return t('tafsirScreen.compact');
  },
  get roomy() {
    return t('tafsirScreen.roomy');
  },
  get typeface() {
    return t('tafsirScreen.typeface');
  },
  get sans() {
    return t('tafsirScreen.sans');
  },
  get serif() {
    return t('tafsirScreen.serif');
  },
  get off() {
    return t('translationAudioOff');
  },
  get on() {
    return t('settingsScreen.on');
  },
  get arabicFace() {
    return t('tafsirScreen.arabicFace');
  },
  get level() {
    return t('tafsirScreen.level');
  },
  get thisEntry() {
    return t('tafsirEntry');
  },
  entryTogether: (span: string) => t('tafsirScreen.entryTogether', { span }),
  entryOne: (ref: string) => t('tafsirScreen.entryOne', { ref }),
  entryNone: (ref: string) => t('tafsirScreen.entryNone', { ref }),
  get length() {
    return t('tafsirScreen.length');
  },
  lengthParts: (minutes: number, parts: number) => t('tafsirScreen.lengthParts', { minutes, parts }),
  lengthOne: (minutes: number) => t('tafsirMinutesRead', { minutes }),
  get none() {
    return t('tafsirScreen.none');
  },
  get searchAyahs() {
    return t('tafsirScreen.searchAyahs');
  },
  get searchPlaceholder() {
    return t('tafsirScreen.searchPlaceholder');
  },
  noMatch: (first: number, last: number) => t('tafsirScreen.noMatch', { first, last }),
};
