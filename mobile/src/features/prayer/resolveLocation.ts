import { cityById, cityForTimeZone, DEFAULT_CITY_ID, type PrayerCity } from './cities';
import type { PrayerSettings } from './settings';

export type PrayerLocation = Pick<PrayerCity, 'latitude' | 'longitude' | 'elevation' | 'timeZone' | 'name'>;

/** The place prayer times are worked out for: the device fix, else the chosen city, else a city in the device's time zone. */
export function resolvePrayerLocation(
  settings: Pick<PrayerSettings, 'useDeviceLocation' | 'cityId'>,
  current: PrayerLocation | null,
): PrayerLocation {
  if (settings.useDeviceLocation && current) return current;
  // If the user explicitly picked a city other than the default, honor their chosen city as the fallback.
  if (settings.cityId && settings.cityId !== DEFAULT_CITY_ID) {
    const chosen = cityById(settings.cityId);
    return { ...chosen, name: chosen.name };
  }
  if (settings.useDeviceLocation) {
    // No device fix yet (or permission declined): a city in the phone's own time zone is far closer
    // than the London default, so the times are at least in the right part of the world.
    const near = cityForTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
    if (near) return { ...near, name: `${near.name} (approx.)` };
  }
  const city = cityById(settings.cityId || DEFAULT_CITY_ID);
  return { ...city, name: city.name };
}
