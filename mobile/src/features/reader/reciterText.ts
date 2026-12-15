import { t } from '../../i18n/store';

/** Wording for the reciter list. The words live in shared/strings (reciterList.*); read at render time. */
export const reciterText = {
  get title() { return t('reciterList.title'); },
  get tapToSwitch() { return t('reciterList.tapToSwitch'); },
  get readingForYou() { return t('reciterList.readingForYou'); },
  get playingSample() { return t('reciterList.playingSample'); },
  get ready() { return t('reciterList.ready'); },
  get loadingSample() { return t('reciterList.loadingSample'); },
  get sampleFailed() { return t('reciterList.sampleFailed'); },
  get stopSample() { return t('reciterList.stopSample'); },
  hearSample: (name: string) => t('reciterList.hearSample', { name }),
  stopSampleOf: (name: string) => t('reciterList.stopSampleOf', { name }),
  get styleGroup() { return t('reciterList.styleGroup'); },
  get searchPlaceholder() { return t('reciterList.searchPlaceholder'); },
  get filter() { return t('reciterList.filter'); },
  get filterAll() { return t('filterAll'); },
  get filterFavourites() { return t('reciterList.filterFavourites'); },
  get filterMujawwad() { return t('reciterList.filterMujawwad'); },
  get filterLearning() { return t('reciterList.filterLearning'); },
  get readingNow() { return t('reciterList.readingNow'); },
  addFavourite: (name: string) => t('reciterList.addFavourite', { name }),
  removeFavourite: (name: string) => t('reciterList.removeFavourite', { name }),
  get noFavourites() { return t('reciterList.noFavourites'); },
  get noMatch() { return t('reciterList.noMatch'); },
  get followsWords() { return t('reciterList.followsWords'); },
  get followsAyahs() { return t('reciterList.followsAyahs'); },
  get styleNotes(): Readonly<Record<string, string>> {
    return {
      Murattal: t('reciterList.styleMurattal'),
      Mujawwad: t('reciterList.styleMujawwad'),
      Muallim: t('reciterList.styleMuallim'),
      'ad-Duri': t('reciterList.styleDuri'),
    };
  },
};
