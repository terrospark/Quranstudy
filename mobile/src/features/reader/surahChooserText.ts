import { t } from '../../i18n/store';

/** Wording of the reader's "Surahs" chooser. The words live in shared/strings (surahChooser.*); read at render time. */
export const surahChooserText = {
  get title() { return t('readTitle'); },
  countAll: (total: number) => t('surahChooser.countAll', { total }),
  countSome: (shown: number, total: number) => t('surahChooser.countSome', { shown, total }),
  get close() { return t('surahChooser.close'); },
  get searchLabel() { return t('surahChooser.searchLabel'); },
  get searchPlaceholder() { return t('surahChooser.searchPlaceholder'); },
  get placeGroup() { return t('surahChooser.placeGroup'); },
  get placeAll() { return t('filterAll'); },
  get placeMakkan() { return t('surahChooser.placeMakkan'); },
  get placeMadinan() { return t('surahChooser.placeMadinan'); },
  get juz() { return t('surahChooser.juz'); },
  get juzGroup() { return t('surahChooser.juzGroup'); },
  juzJump: (n: number) => t('surahChooser.juzJump', { n }),
  get nowReading() { return t('surahChooser.nowReading'); },
  nowSub: (ayah: number, total: number, meaning: string) => t('surahChooser.nowSub', { ayah, total, meaning }),
  get progress() { return t('surahChooser.progress'); },
  get play() { return t('surahChooser.play'); },
  get about() { return t('surahChooser.about'); },
  rowSub: (meaning: string, ayahs: number) => t('surahChooser.rowSub', { meaning, ayahs }),
  rowLabel: (id: number, name: string, meaning: string, ayahs: number, page: number, current: boolean) =>
    t(current ? 'surahChooser.rowLabelCurrent' : 'surahChooser.rowLabel', { id, name, meaning, ayahs, page }),
  get emptyTitle() { return t('surahChooser.emptyTitle'); },
  get emptyBody() { return t('surahChooser.emptyBody'); },
  get clear() { return t('surahChooser.clear'); },
  get open() { return t('surahChooser.open'); },
  opensAt: (page: number, juz: number) => t('surahChooser.opensAt', { page, juz }),
};
