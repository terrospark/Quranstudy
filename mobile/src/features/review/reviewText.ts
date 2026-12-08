import { t } from '../../i18n/store';

/** Wording for the review session. The words live in shared/strings; read at render time. */
export const reviewText = {
  /** Under the Review title once the last ayah is answered. */
  get reviewSessionFinished() {
    return t('reviewSession.finished');
  },
  /** Summary button: the same ayat again, from the first. */
  get reviewStartAgain() {
    return t('methodStartOver');
  },
};
