import * as Location from 'expo-location';
import { useEffect } from 'react';
import { create } from 'zustand';
import { cityById, cityForTimeZone, DEFAULT_CITY_ID, type PrayerCity } from './cities';
import { usePrayerSettings } from './settings';

export type PrayerLocation = Pick<PrayerCity, 'latitude' | 'longitude' | 'timeZone' | 'name'>;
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
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    state.setCurrent({
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      timeZone: timezone,
      name: 'Current location',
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
