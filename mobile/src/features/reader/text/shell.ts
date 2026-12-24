import type { MessageKey } from '../../../i18n/generated/catalog';
import { t } from '../../../i18n/store';

/** Strings for the reader shell: the header sub-line and the seven first-use tips. Read at render time. */
export const shellText = {
  /** Header sub-line on a Mushaf page, e.g. "Page 3 · Juz 1 · Ayah 6 to 16". */
  pageLine: (page: number, juz: number, from?: number, to?: number) =>
    !from
      ? t('readerShell.pageLine', { page, juz })
      : to && to !== from
        ? t('readerShell.pageLineAyahs', { page, juz, from, to })
        : t('readerShell.pageLineAyah', { page, juz, from }),
  tipStep: (n: number, of: number) => t('readerShell.tipStep', { n, total: of }),
  get skipTips() {
    return t('readerShell.skipTips');
  },
  get next() {
    return t('tipNext');
  },
  get gotIt() {
    return t('readerShell.gotIt');
  },
  get back() {
    return t('readerShell.tipBack');
  },
  /** Said and shown when the Learner has pressed and held the lit lines. */
  get holdDone() {
    return t('readerShell.holdDone');
  },
  get tips(): readonly { title: string; body: string }[] {
    return [0, 1, 2, 3, 4, 5, 6].map((i) => ({
      title: t(`readerShell.tips.${i}.title` as MessageKey),
      body: t(`readerShell.tips.${i}.body` as MessageKey),
    }));
  },
};
