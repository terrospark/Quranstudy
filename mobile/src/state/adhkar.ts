/**
 * Device-only Ḥiṣn al-Muslim state: today's tap counts, favourites, last opened chapter.
 * Nothing here is ever sent to a server and nothing here imports api/ or sync/.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { AdhkarSlot } from '../features/adhkar/types';

const pad = (n: number) => String(n).padStart(2, '0');

/** 'YYYY-MM-DD' in the device's local time (not UTC). */
export function localDay(now: Date): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** `2026-12-15:27:morning`, or `2026-12-15:40` when the chapter was opened without a slot. */
export function progressKey(day: string, chapterId: number, slot: AdhkarSlot | null): string {
  return slot ? `${day}:${chapterId}:${slot}` : `${day}:${chapterId}`;
}

type Progress = Record<string, Record<number, number>>;

interface AdhkarState {
  favourites: number[];
  lastOpened: number | null;
  showTranslit: boolean;
  progress: Progress; // key → itemId → taps
  tap: (key: string, itemId: number) => void;
  resetChapter: (key: string) => void;
  toggleFavourite: (chapterId: number) => void;
  opened: (chapterId: number) => void;
  setShowTranslit: (v: boolean) => void;
}

/** A tap count is always a finite, non-negative integer, whatever storage held. */
function cleanTaps(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
}

/**
 * Progress only matters for today and yesterday: the adhkar day begins at Fajr (`adhkarDay`), so
 * before Fajr the night still counts for yesterday. Keep keys that start with `today:` or
 * `yesterday:` (the colon makes the match exact), and drop the rest.
 */
export function dropOldProgress(progress: Progress, today: string): Progress {
  const [y, m, d] = today.split('-').map(Number);
  const prefixes = [`${today}:`, `${localDay(new Date(y!, m! - 1, d! - 1))}:`];
  return Object.fromEntries(Object.entries(progress).filter(([key]) => prefixes.some((p) => key.startsWith(p))));
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isId = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0;

function cleanProgress(raw: unknown): Progress {
  const out: Progress = {};
  if (!isObject(raw)) return out;
  for (const [key, items] of Object.entries(raw)) {
    if (!isObject(items)) continue;
    const taps: Record<number, number> = {};
    for (const [id, n] of Object.entries(items)) taps[Number(id)] = cleanTaps(n);
    out[key] = taps;
  }
  return out;
}

export const useAdhkar = create<AdhkarState>()(
  persist(
    (set) => ({
      favourites: [],
      lastOpened: null,
      showTranslit: true,
      progress: {},
      tap: (key, itemId) =>
        set((s) => {
          const items = s.progress[key] ?? {};
          return { progress: { ...s.progress, [key]: { ...items, [itemId]: cleanTaps(items[itemId]) + 1 } } };
        }),
      resetChapter: (key) =>
        set((s) => {
          const { [key]: _gone, ...rest } = s.progress;
          return { progress: rest };
        }),
      toggleFavourite: (chapterId) =>
        set((s) => ({
          favourites: s.favourites.includes(chapterId)
            ? s.favourites.filter((id) => id !== chapterId)
            : [...s.favourites, chapterId],
        })),
      opened: (chapterId) => set({ lastOpened: chapterId }),
      setShowTranslit: (v) => set({ showTranslit: v }),
    }),
    {
      name: 'jariya.adhkar',
      storage: createJSONStorage(() => AsyncStorage),
      version: 1,
      // Storage is untrusted: rebuild each field, drop progress older than yesterday.
      merge: (persisted, current) => {
        const p = isObject(persisted) ? persisted : {};
        return {
          ...current,
          favourites: Array.isArray(p.favourites) ? p.favourites.filter(isId) : current.favourites,
          lastOpened: isId(p.lastOpened) ? p.lastOpened : null,
          showTranslit: typeof p.showTranslit === 'boolean' ? p.showTranslit : current.showTranslit,
          progress: dropOldProgress(cleanProgress(p.progress), localDay(new Date())),
        };
      },
    },
  ),
);
