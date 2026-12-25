import { t } from '../../i18n/store';
import type { CompassPoint } from './geo';

export const mosquesText = {
  get link() { return t('mosques.link'); },
  get title() { return t('mosques.title'); },
  get fromYou() { return t('mosques.fromYou'); },
  get useLocation() { return t('mosques.useLocation'); },
  get finding() { return t('mosques.finding'); },
  get loading() { return t('mosques.loading'); },
  get unnamed() { return t('mosques.unnamed'); },
  get directions() { return t('mosques.directions'); },
  get none() { return t('mosques.none'); },
  get unavailable() { return t('mosques.unavailable'); },
  get offline() { return t('mosques.offline'); },
  get searchMaps() { return t('mosques.searchMaps'); },
  get searchTerm() { return t('mosques.searchTerm'); },
  get credit() { return t('mosques.credit'); },
  get geoapify() { return t('mosques.geoapify'); },
  get privacy() { return t('mosques.privacy'); },
};

export const distancesFromCity = (city: string) => t('mosques.fromCity', { city });
export const directionsTo = (name: string) => t('mosques.directionsTo', { name });

/** "350 m", "1.4 km", "12 km": no finer than a straight line on a map is worth. */
export function distanceText(km: number): string {
  if (km < 0.975) return t('mosques.metres', { m: String(Math.max(50, Math.round((km * 1000) / 50) * 50)) });
  return t('mosques.kilometres', { km: km < 9.95 ? km.toFixed(1).replace(/\.0$/, '') : String(Math.round(km)) });
}

export const whereText = (km: number, towards: CompassPoint) =>
  t('mosques.where', { distance: distanceText(km), direction: t(`mosques.${towards}`) });
