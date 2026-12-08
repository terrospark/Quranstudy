import type { MessageKey } from '../../../i18n/generated/catalog';
import { t } from '../../../i18n/store';

/** Strings for the reader settings sheet (four tabs, live preview, reset). Read at render time. */
export const settingsText = {
  get close() {
    return t('readerSettingsSheet.close');
  },
  get reset() {
    return t('readerSettingsSheet.reset');
  },
  get resetLabel() {
    return t('readerSettingsSheet.resetLabel');
  },
  resetScale: (title: string) => t('readerSettingsSheet.resetScale', { title: title.toLowerCase() }),
  get preview() {
    return t('readerSettingsSheet.preview');
  },
  /** An ayah reference: the same in every interface language. */
  previewRef: '24:35',
  get previewTranslation() {
    return t('readerSettingsSheet.previewTranslation');
  },
  get previewGlosses(): readonly string[] {
    return [0, 1, 2].map((i) => t(`readerSettingsSheet.previewGlosses.${i}` as MessageKey));
  },
  get tabsLabel() {
    return t('readerSettingsSheet.tabsLabel');
  },
  get tabs(): Record<SettingsTab, string> {
    return { page: t('readerDock.page'), meaning: t('wordLineMeaning'), sound: t('dailyAyah.sound'), aids: t('readerSettingsSheet.tabAids') };
  },
  get paper() {
    return t('themePaper');
  },
  get paperNoteMatch() {
    return t('readerSettingsSheet.paperNoteMatch');
  },
  get paperNoteMushaf() {
    return t('readerSettingsSheet.paperNoteMushaf');
  },
  get paperNoteStudy() {
    return t('readerSettingsSheet.paperNoteStudy');
  },
  get morePaper() {
    return t('readerSettingsSheet.morePaper');
  },
  get movesBy() {
    return t('readerSettingsSheet.movesBy');
  },
  get turnPages() {
    return t('readerDock.turnPages');
  },
  get scrollFreely() {
    return t('readerDock.scrollFreely');
  },
  get wordScript() {
    return t('readerDock.wordScript');
  },
  get reciterNone() {
    return t('readerSettingsSheet.reciterNone');
  },
  get carryOn() {
    return t('readerSettingsSheet.carryOn');
  },
  get carryOnNote() {
    return t('readerSettingsSheet.carryOnNote');
  },
  get highlightNote() {
    return t('readerSettingsSheet.highlightNote');
  },
  get tajweedNote() {
    return t('readerSettingsSheet.tajweedNote');
  },
  get tajweedGuide() {
    return t('readerSettingsSheet.tajweedGuide');
  },
  get offlineMushaf() {
    return t('settingsScreen.offlineMushaf');
  },
  offlinePages: (saved: number, total: number) => t('readerSettingsSheet.offlinePages', { saved, total }),
  get keepScreenOnNote() {
    return t('readerSettingsSheet.keepScreenOnNote');
  },
  get mushafLetters() {
    return t('readerSettingsSheet.mushafLetters');
  },
  get mushafLettersNote() {
    return t('readerSettingsSheet.mushafLettersNote');
  },
};

export const SETTINGS_TABS = ['page', 'meaning', 'sound', 'aids'] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];
