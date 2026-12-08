import { useSyncExternalStore } from 'react';
import { AppState, type NativeEventSubscription } from 'react-native';
import { getZonedDateParts } from './times';

/** How often the prayer screens move on: countdowns show minutes, so twice a minute is plenty. */
export const PRAYER_TICK_MS = 30_000;

let now = new Date();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
let appState: NativeEventSubscription | null = null;

function tick(): void {
  now = new Date();
  listeners.forEach((listener) => listener());
}

function startTimer(): void {
  if (timer === null) timer = setInterval(tick, PRAYER_TICK_MS);
}

function stopTimer(): void {
  if (timer !== null) clearInterval(timer);
  timer = null;
}

/**
 * One clock for every prayer view. It runs only while something shows prayer times and the app is
 * in front: behind a locked screen (Quran audio keeps the app alive) it stops, and on return it
 * catches up at once.
 */
function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1) {
    now = new Date();
    if (AppState.currentState !== 'background' && AppState.currentState !== 'inactive') startTimer();
    appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        tick();
        startTimer();
      } else {
        stopTimer();
      }
    });
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    stopTimer();
    appState?.remove();
    appState = null;
  };
}

const getNow = () => now;

/** The current time, moving on every {@link PRAYER_TICK_MS} while the app is in front. */
export function usePrayerNow(): Date {
  return useSyncExternalStore(subscribe, getNow, getNow);
}

let dayCache: { at: Date; timeZone: string; key: string } | null = null;

function dayKey(timeZone: string): string {
  if (dayCache && dayCache.at === now && dayCache.timeZone === timeZone) return dayCache.key;
  const { year, month, day } = getZonedDateParts(now, timeZone);
  dayCache = { at: now, timeZone, key: `${year}-${month}-${day}` };
  return dayCache.key;
}

/** Today's date in a time zone as `YYYY-M-D`. A view using it re-renders only when the day changes. */
export function usePrayerDay(timeZone: string): string {
  const read = () => dayKey(timeZone);
  return useSyncExternalStore(subscribe, read, read);
}

/** Stops the clock and forgets its listeners; for unit tests only. */
export function resetPrayerClockForTests(): void {
  stopTimer();
  appState?.remove();
  appState = null;
  listeners.clear();
  dayCache = null;
  now = new Date();
}
