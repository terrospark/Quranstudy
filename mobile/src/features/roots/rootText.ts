import { t } from '../../i18n/store';

/** Wording of the Root page. The words live in shared/strings (rootPage.*); read at render time. */
export const rootText = {
  /** Under the words heading. */
  get touchAWord() { return t('rootPage.touchAWord'); },
  /** Under the map heading: the surah in gold and how many of the root's words it holds. */
  mapLine: (chapter: number, name: string, words: number) => t('rootPage.mapLine', { chapter, name, words }),
  /** Spoken hint of the map, which is one control. */
  get mapHint() { return t('rootPage.mapHint'); },
  /** Spoken hint of an ayah card. */
  get openInReader() { return t('rootPage.openInReader'); },
};
