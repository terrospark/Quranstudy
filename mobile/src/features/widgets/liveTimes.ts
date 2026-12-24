import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { PrayerDay } from '../prayer/schedule';
import { PRAYER_NAMES, instantToWallTime, type PrayerName } from '../prayer/times';

/** The days worked out from the last real location fix: what the widget shows, and no coordinates. */
export interface HeldTimes {
  /** The calculation settings they were worked out with. */
  method: string;
  name: string;
  timeZone: string;
  days: { date: string; times: Record<PrayerName, number> }[];
}

interface LiveTimes {
  held: HeldTimes | null;
  /** False until `held` is read back from the phone. */
  ready: boolean;
}

/** Keeps the last true times over a restart, so a city guessed from the time zone does not replace them. */
export const useLiveTimes = create<LiveTimes>()(
  persist((): LiveTimes => ({ held: null, ready: false }), {
    name: 'jariya.widgets.liveTimes',
    storage: createJSONStorage(() => AsyncStorage),
    partialize: ({ held }) => ({ held }) as LiveTimes,
    // Also when reading failed: then nothing is known, and a guess is better than an empty widget.
    onRehydrateStorage: () => () => queueMicrotask(() => useLiveTimes.setState({ ready: true })),
  }),
);

export function holdTimes(held: HeldTimes | null): void {
  const before = useLiveTimes.getState().held;
  // Asked on every publish, and that is every few bead taps: written only when something changed.
  if (JSON.stringify(before) !== JSON.stringify(held)) useLiveTimes.setState({ held });
}

export const toHeld = (method: string, name: string, timeZone: string, days: PrayerDay[]): HeldTimes => ({
  method,
  name,
  timeZone,
  days: days.map(({ date, times }) => ({
    date,
    times: Object.fromEntries(PRAYER_NAMES.map((p) => [p, times[p].getTime()])) as Record<PrayerName, number>,
  })),
});

/** The held days from today on, or null when they have run out or the calculation settings have changed. */
export function heldDays(held: HeldTimes | null, method: string, now: Date): PrayerDay[] | null {
  if (!held || held.method !== method) return null;
  const today = instantToWallTime(now, held.timeZone).toISOString().slice(0, 10);
  const days = held.days
    .filter((d) => d.date >= today)
    .map(({ date, times }) => ({
      date,
      times: Object.fromEntries(PRAYER_NAMES.map((p) => [p, new Date(times[p])])) as Record<PrayerName, Date>,
    }));
  return days.length > 0 ? days : null;
}
