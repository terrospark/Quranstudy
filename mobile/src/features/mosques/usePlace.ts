import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { selectedPrayerLocation } from '../prayer/location';
import type { Point } from './geo';

export interface Place {
  point: Point;
  /** The city the distances are measured from, or null when they are from the phone itself. */
  city: string | null;
}

/** What tapping "Use my location" can do: nothing left to ask, ask, or go to the phone's settings. */
export type LocationAsk = 'none' | 'ask' | 'settings';

const RECENT_MS = 5 * 60 * 1000;

function prayerCity(): Place {
  const { latitude, longitude, name } = selectedPrayerLocation();
  return { point: { latitude, longitude }, city: name.replace(/ \(approx\.\)$/, '') };
}

async function phonePlace(): Promise<Place> {
  const position =
    (await Location.getLastKnownPositionAsync({ maxAge: RECENT_MS, requiredAccuracy: 1000 })) ??
    (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
  const { latitude, longitude } = position.coords;
  return { point: { latitude, longitude }, city: null };
}

/**
 * Where to look from: the phone if it already may say, else the city chosen for prayer times. It
 * never asks by itself, and it leaves the prayer times' own place alone. `place` is null while
 * the phone is being found.
 */
export function usePlace(): { place: Place | null; ask: LocationAsk; locateMe: () => Promise<void> } {
  const [place, setPlace] = useState<Place | null>(null);
  const [ask, setAsk] = useState<LocationAsk>('none');
  const mounted = useRef(true);

  const settle = useCallback(async (permission: Pick<Location.LocationPermissionResponse, 'granted' | 'canAskAgain'>) => {
    let next = prayerCity();
    let left: LocationAsk = permission.granted ? 'none' : permission.canAskAgain ? 'ask' : 'settings';
    if (permission.granted) {
      try {
        next = await phonePlace();
      } catch {
        // Location is switched off, or there is no fix: the city still answers, and it can be tried again.
        left = 'ask';
      }
    }
    if (!mounted.current) return;
    setPlace(next);
    setAsk(left);
  }, []);

  const check = useCallback(async () => {
    try {
      await settle(await Location.getForegroundPermissionsAsync());
    } catch {
      await settle({ granted: false, canAskAgain: true });
    }
  }, [settle]);

  useEffect(() => {
    mounted.current = true;
    void check();
    // Back from the phone's settings, or from a walk.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    return () => {
      mounted.current = false;
      sub.remove();
    };
  }, [check]);

  const locateMe = useCallback(async () => {
    setPlace(null);
    try {
      await settle(await Location.requestForegroundPermissionsAsync());
    } catch {
      await settle({ granted: false, canAskAgain: true });
    }
  }, [settle]);

  return { place, ask, locateMe };
}
