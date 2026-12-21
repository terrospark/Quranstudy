// Helpers for the hidden "Device checks" screen (app/quran-lock-spike.tsx). Internal developer tool:
// plain English, a log kept on the phone only, nothing sent anywhere.
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SelfLockConfig } from '../../../native/quranSelfLock';

export const SPIKE_LOG_KEY = 'jariya.quranLockSpike.log';
export const SPIKE_BG_KEY = 'jariya.quranLockSpike.bgRuns';
const CAP = 200;
const WAKE_MS = 2 * 60_000;

async function readList<T>(key: string): Promise<T[]> {
  try {
    const raw = await AsyncStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

async function writeCapped<T>(key: string, items: T[]): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(items.slice(-CAP)));
}

export const readLog = () => readList<string>(SPIKE_LOG_KEY);

/** Adds one line to the on-phone log (newest last, 200 lines kept). */
export async function appendLog(line: string): Promise<void> {
  await writeCapped(SPIKE_LOG_KEY, [...(await readLog()), line]);
}

export const clearLog = () => AsyncStorage.removeItem(SPIKE_LOG_KEY);

export const readBackgroundRuns = () => readList<number>(SPIKE_BG_KEY);

/** Called by the background task on a phone in the test build: when did iOS actually wake us? */
export async function recordBackgroundRun(now: number = Date.now()): Promise<void> {
  await writeCapped(SPIKE_BG_KEY, [...(await readBackgroundRuns()), now]);
}

function gap(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

/** One line per background run: its time and the gap since the run before. Newest last. */
export function formatRunLog(runs: number[]): string[] {
  const sorted = [...runs].sort((a, b) => a - b);
  return sorted.map((t, i) => `${new Date(t).toISOString()}  +${gap(i === 0 ? 0 : t - sorted[i - 1])}`);
}

function minuteOfDay(nowMs: number): number {
  const d = new Date(nowMs);
  return d.getHours() * 60 + d.getMinutes();
}

/** The child lock as it would be a minute after the Lock Start Time, rules fetched just now, no override. */
export function shieldNowConfig(nowMs: number): SelfLockConfig {
  return {
    enabled: true,
    mode: 'child',
    startMinutes: Math.max(0, minuteOfDay(nowMs) - 1),
    lastSyncMs: nowMs,
    openUntilMs: null,
  };
}

/** The same lock held open for two minutes, as a Parent Override would: the phone should block again by itself. */
export function wakeInTwoMinutesConfig(nowMs: number): SelfLockConfig {
  return { ...shieldNowConfig(nowMs), openUntilMs: nowMs + WAKE_MS };
}

/** The lock switched off, as when the Parent turns it off. */
export const stopBlockingConfig = (nowMs: number): SelfLockConfig => ({
  enabled: false,
  mode: 'child',
  startMinutes: Math.max(0, minuteOfDay(nowMs) - 1),
  lastSyncMs: nowMs,
  openUntilMs: null,
});
