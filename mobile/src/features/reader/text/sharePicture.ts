import { t } from '../../../i18n/store';

/** The buttons under the share card, read at render time. */
export const sharePictureText = {
  get save() {
    return t('sharePicture.save');
  },
  get saving() {
    return t('lessonSaving');
  },
  get saved() {
    return t('sharePicture.saved');
  },
  get share() {
    return t('freeroamShare');
  },
  get failed() {
    return t('sharePicture.failed');
  },
  get deniedTitle() {
    return t('sharePicture.deniedTitle');
  },
  get deniedBody() {
    return t('sharePicture.deniedBody');
  },
  get openSettings() {
    return t('reciteOpenSettings');
  },
  get notNow() {
    return t('quranLockParentNotNow');
  },
};
