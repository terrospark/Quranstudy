import * as Location from 'expo-location';
import { useEffect } from 'react';
import { create } from 'zustand';
import { cityById, cityForTimeZone, DEFAULT_CITY_ID, PRAYER_CITIES, type PrayerCity } from './cities';
import { usePrayerSettings } from './settings';

export type PrayerLocation = Pick<PrayerCity, 'latitude' | 'longitude' | 'elevation' | 'timeZone' | 'name'>;

/** Finds the closest offline city within `maxDegrees` (~350 km) of the given coordinates. */
function nearestCity(latitude: number, longitude: number, maxDegrees = 3.2): PrayerCity | undefined {
  let best: PrayerCity | undefined;
  let bestDistSq = maxDegrees * maxDegrees;
  for (const city of PRAYER_CITIES) {
    const dLat = city.latitude - latitude;
    const dLon = city.longitude - longitude;
    const distSq = dLat * dLat + dLon * dLon;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      best = city;
    }
  }
  return best;
}

type LocationState = {
  current: PrayerLocation | null;
  status: 'idle' | 'loading' | 'available' | 'denied' | 'unavailable';
  requested: boolean;
  setCurrent: (current: PrayerLocation | null) => void;
  setStatus: (status: LocationState['status']) => void;
  setRequested: (requested: boolean) => void;
};

const useLocationState = create<LocationState>((set) => ({
  current: null,
  status: 'idle',
  requested: false,
  setCurrent: (current) => set({ current }),
  setStatus: (status) => set({ status }),
  setRequested: (requested) => set({ requested }),
}));

export function useCurrentPrayerLocation() {
  return useLocationState((state) => state.current);
}

export function selectedPrayerLocation(current = useLocationState.getState().current): PrayerLocation {
  const settings = usePrayerSettings.getState();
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

export async function requestPrayerLocation(): Promise<boolean> {
  const state = useLocationState.getState();
  state.setRequested(true);
  state.setStatus('loading');
  try {
    let permission = await Location.getForegroundPermissionsAsync();
    if (!permission.granted && permission.canAskAgain) permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) {
      state.setCurrent(null);
      state.setStatus('denied');
      return false;
    }
    const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    const matchedCity = nearestCity(position.coords.latitude, position.coords.longitude);
    const deviceTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const rawAltitude = position.coords.altitude;
    const elevation = typeof rawAltitude === 'number' && Number.isFinite(rawAltitude) && rawAltitude > 0
      ? Math.round(rawAltitude)
      : (matchedCity?.elevation ?? 0);
    state.setCurrent({
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      elevation,
      timeZone: matchedCity?.timeZone ?? deviceTimeZone,
      name: matchedCity ? matchedCity.name : 'Current location',
    });
    state.setStatus('available');
    return true;
  } catch {
    state.setCurrent(null);
    state.setStatus('unavailable');
    return false;
  }
}

/** Keep permission prompting behind an explicit toggle/button; Today uses cached location if granted. */
export function usePrayerLocation() {
  const current = useLocationState((state) => state.current);
  const status = useLocationState((state) => state.status);
  const requested = useLocationState((state) => state.requested);
  const settings = usePrayerSettings();
  useEffect(() => {
    if (settings.useDeviceLocation && !requested && status === 'idle') void requestPrayerLocation();
  }, [settings.useDeviceLocation, requested, status]);
  const location = selectedPrayerLocation(current);
  return { location, status, request: requestPrayerLocation, deviceLocationActive: settings.useDeviceLocation && !!current };
}
