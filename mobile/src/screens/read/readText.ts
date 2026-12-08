import { t } from '../../i18n/store';

/** Wording for the Read tab. The words live in shared/strings; read at render time. */
export const readText = {
  get readFindSurah() { return t('tafsirFindSurah'); },
  get readNoSurahMatches() { return t('readTab.noSurahMatches'); },
  get readClearFind() { return t('readTab.clearFind'); },
};
