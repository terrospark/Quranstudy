import * as Location from 'expo-location';
import { useEffect } from 'react';
import { create } from 'zustand';
import { PRAYER_CITIES, type PrayerCity } from './cities';
import { resolvePrayerLocation, type PrayerLocation } from './resolveLocation';
import { usePrayerSettings } from './settings';

export type { PrayerLocation };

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

/** How the location request stands, without making one: for code that runs before the Learner has asked for anything. */
export function usePrayerLocationStatus() {
  return useLocationState((state) => state.status);
}

export function selectedPrayerLocation(current = useLocationState.getState().current): PrayerLocation {
  return resolvePrayerLocation(usePrayerSettings.getState(), current);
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
