import { PRAYER_CITIES, cityForTimeZone, type PrayerCity } from '../prayer/cities';

export interface CityGroup {
  country: string;
  cities: PrayerCity[];
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * The app's prayer cities that match a search, grouped by country, countries and cities in
 * alphabetical order. A city matches on its own name or its country's.
 */
export function cityGroups(query: string, cities: readonly PrayerCity[] = PRAYER_CITIES): CityGroup[] {
  const q = fold(query.trim());
  const byCountry = new Map<string, PrayerCity[]>();
  for (const city of cities) {
    if (q && !fold(`${city.name} ${city.country}`).includes(q)) continue;
    byCountry.set(city.country, [...(byCountry.get(city.country) ?? []), city]);
  }
  return [...byCountry.keys()]
    .sort((a, b) => a.localeCompare(b))
    .map((country) => ({ country, cities: byCountry.get(country)!.sort((a, b) => a.name.localeCompare(b.name)) }));
}

/** The city in the phone's own time zone, if the app has one there. */
export function suggestedCity(): PrayerCity | null {
  try {
    return cityForTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone) ?? null;
  } catch {
    return null;
  }
}
