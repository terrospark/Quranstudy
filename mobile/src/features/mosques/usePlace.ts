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
/** Indoors a fix may never come: then the city answers instead. */
const FIX_TIMEOUT_MS = 15_000;
/** How long the last position found on this screen stands in for one that does not come. */
const KEEP_MS = 60 * 60 * 1000;

function prayerCity(): Place {
  // Never the position prayer times last had from the phone: the Learner may have withdrawn it since.
  const { latitude, longitude, name } = selectedPrayerLocation(null);
  return { point: { latitude, longitude }, city: name.replace(/ \(approx\.\)$/, '') };
}

async function inTime<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('no position in time')), FIX_TIMEOUT_MS);
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

async function phonePlace(): Promise<Place> {
  const position = await inTime(
    Location.getLastKnownPositionAsync({ maxAge: RECENT_MS, requiredAccuracy: 1000 }).then(
      (known) => known ?? Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
    ),
  );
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
  const lastFound = useRef<{ place: Place; at: number } | null>(null);

  const settle = useCallback(async (permission: Pick<Location.LocationPermissionResponse, 'granted' | 'canAskAgain'>) => {
    let next = prayerCity();
    let left: LocationAsk = permission.granted ? 'none' : permission.canAskAgain ? 'ask' : 'settings';
    if (permission.granted) {
      try {
        next = await phonePlace();
        lastFound.current = { place: next, at: Date.now() };
      } catch {
        const last = lastFound.current;
        // Back indoors: the place found a moment ago is nearer the truth than the city. Not once
        // location is switched off, which is the Learner taking it back.
        if (last && Date.now() - last.at < KEEP_MS && (await Location.hasServicesEnabledAsync().catch(() => false))) {
          next = last.place;
        } else {
          // Location is switched off, or there is no fix: the city still answers, and it can be tried again.
          left = 'ask';
        }
      }
    } else {
      lastFound.current = null;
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
