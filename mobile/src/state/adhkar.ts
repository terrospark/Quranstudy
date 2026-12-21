/**
 * Device-only Ḥiṣn al-Muslim state: today's tap counts, favourites, last opened chapter, and where
 * the recordings are (as the server last said). Nothing here is ever sent to a server and nothing
 * here imports api/ or sync/.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { DEFAULT_TEXT_SIZE, isTextSize, type DhikrTextSize } from '../features/adhkar/textSize';
import type { AdhkarSlot } from '../features/adhkar/types';
import type { LanguageCode } from '../i18n/generated/catalog';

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

/**
 * Whether a dhikr shows its transliteration: the Learner's own choice when they made one, else off
 * in the Arabic interface (an Arabic reader needs no Latin letters) and on in any other (R18).
 */
export function translitShown(choice: boolean | null, code: LanguageCode): boolean {
  return choice ?? code !== 'ar';
}

/**
 * Whether a dhikr shows its English meaning. Only the Arabic interface lets the Learner choose
 * (hidden until they do: an Arabic reader reads the Arabic alone); every other interface shows it.
 */
export function meaningShown(choice: boolean | null, code: LanguageCode): boolean {
  return code === 'ar' ? (choice ?? false) : true;
}

/** Where the recordings are: `<baseUrl>/<id>.mp3` for each dhikr id in `ids`. */
export interface AdhkarAudio {
  baseUrl: string;
  ids: number[];
}

interface AdhkarState {
  favourites: number[];
  lastOpened: number | null;
  /** The Learner's transliteration choice; null until they make one (see `translitShown`). */
  showTranslit: boolean | null;
  /** The Learner's meaning choice in the Arabic interface; null until they make one (see `meaningShown`). */
  showMeaning: boolean | null;
  /** How large the words on a dhikr page are (see `textSize.ts`). */
  textSize: DhikrTextSize;
  progress: Progress; // key → itemId → taps
  tap: (key: string, itemId: number) => void;
  /** Takes one count back, never below none; a dhikr that was done is no longer done when it falls short of its count. */
  untap: (key: string, itemId: number) => void;
  resetChapter: (key: string) => void;
  /** Puts a chapter's counts back as a snapshot of them was taken (the undo of `resetChapter`). */
  restoreChapter: (key: string, snapshot: Record<number, number>) => void;
  toggleFavourite: (chapterId: number) => void;
  opened: (chapterId: number) => void;
  setShowTranslit: (v: boolean) => void;
  setShowMeaning: (v: boolean) => void;
  setTextSize: (v: DhikrTextSize) => void;
  /** The recordings, kept on the phone so they play offline; null while none are known. */
  audio: AdhkarAudio | null;
  /** When the server was last asked about the recordings (ms since epoch); 0 = never. */
  audioCheckedAt: number;
  setAudio: (audio: AdhkarAudio | null, at: number) => void;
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

/** A recordings list from storage or the server, or null when it is not one: https only, ids whole and positive. */
export function cleanAudio(raw: unknown): AdhkarAudio | null {
  if (!isObject(raw) || typeof raw.baseUrl !== 'string' || !Array.isArray(raw.ids)) return null;
  const baseUrl = raw.baseUrl.replace(/\/+$/, '');
  if (!/^https:\/\/[^/\s]+/.test(baseUrl) || /\s/.test(baseUrl)) return null;
  const ids = [...new Set(raw.ids.filter(isId))];
  return ids.length > 0 ? { baseUrl, ids } : null;
}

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
      showTranslit: null,
      showMeaning: null,
      textSize: DEFAULT_TEXT_SIZE,
      progress: {},
      tap: (key, itemId) =>
        set((s) => {
          const items = s.progress[key] ?? {};
          return { progress: { ...s.progress, [key]: { ...items, [itemId]: cleanTaps(items[itemId]) + 1 } } };
        }),
      untap: (key, itemId) =>
        set((s) => {
          const items = s.progress[key] ?? {};
          const taps = cleanTaps(items[itemId]);
          if (taps === 0) return s;
          return { progress: { ...s.progress, [key]: { ...items, [itemId]: taps - 1 } } };
        }),
      resetChapter: (key) =>
        set((s) => {
          const { [key]: _gone, ...rest } = s.progress;
          return { progress: rest };
        }),
      restoreChapter: (key, snapshot) =>
        set((s) => ({ progress: { ...s.progress, [key]: Object.fromEntries(Object.entries(snapshot).map(([id, n]) => [id, cleanTaps(n)])) } })),
      toggleFavourite: (chapterId) =>
        set((s) => ({
          favourites: s.favourites.includes(chapterId)
            ? s.favourites.filter((id) => id !== chapterId)
            : [...s.favourites, chapterId],
        })),
      opened: (chapterId) => set({ lastOpened: chapterId }),
      setShowTranslit: (v) => set({ showTranslit: v }),
      setShowMeaning: (v) => set({ showMeaning: v }),
      setTextSize: (v) => set({ textSize: isTextSize(v) ? v : DEFAULT_TEXT_SIZE }),
      audio: null,
      audioCheckedAt: 0,
      setAudio: (audio, at) => set({ audio, audioCheckedAt: at }),
    }),
    {
      name: 'jariya.adhkar',
      storage: createJSONStorage(() => AsyncStorage),
      // 2: showTranslit may be null (never chosen). Version 1 stored its default `true` as though
      // chosen, so a version 1 `true` reads as never chosen; a `false` was always the Learner's.
      version: 2,
      migrate: (persisted: unknown, version: number): unknown => {
        if (version < 2 && isObject(persisted) && persisted.showTranslit === true) return { ...persisted, showTranslit: null };
        return persisted;
      },
      // Storage is untrusted: rebuild each field, drop progress older than yesterday. What storage
      // does not hold keeps the value already in memory (done before storage was read).
      merge: (persisted, current) => {
        const p = isObject(persisted) ? persisted : {};
        return {
          ...current,
          favourites: Array.isArray(p.favourites) ? p.favourites.filter(isId) : current.favourites,
          lastOpened: isId(p.lastOpened) ? p.lastOpened : current.lastOpened,
          showTranslit: typeof p.showTranslit === 'boolean' ? p.showTranslit : current.showTranslit,
          showMeaning: typeof p.showMeaning === 'boolean' ? p.showMeaning : current.showMeaning,
          textSize: isTextSize(p.textSize) ? p.textSize : current.textSize,
          audio: 'audio' in p ? cleanAudio(p.audio) : current.audio,
          audioCheckedAt:
            typeof p.audioCheckedAt === 'number' && Number.isFinite(p.audioCheckedAt) && p.audioCheckedAt > 0
              ? p.audioCheckedAt
              : current.audioCheckedAt,
          progress: dropOldProgress({ ...current.progress, ...cleanProgress(p.progress) }, localDay(new Date())),
        };
      },
    },
  ),
);
