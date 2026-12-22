import { t } from '../../../i18n/store';

/**
 * The ayah menu's quick row (Save, Copy, Share, Note), read at render time.
 * The spoken names stay the existing catalog entries (copy.saveAyah, copy.copyAyah, copy.shareAyah, copy.noteAdd and their pairs).
 */
export const ayahMenuText = {
  get save() {
    return t('bookmarkSave');
  },
  get saved() {
    return t('ayahMenu.saved');
  },
  get copy() {
    return t('tafsirScreen.copy');
  },
  get share() {
    return t('freeroamShare');
  },
  get note() {
    return t('ayahMenu.note');
  },
};
