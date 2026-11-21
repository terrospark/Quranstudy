import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type AyahMemoStatus = 'new' | 'learning' | 'memorized';

export interface BookmarkItem {
  verseKey: string;
  chapter: number;
  verse: number;
  pageNumber?: number;
  createdAt: number;
}

interface BookmarksState {
  items: BookmarkItem[];
  /** Quick local Hifz memorization status per verseKey ('learning' | 'memorized'). */
  memos: Record<string, AyahMemoStatus>;
  toggleBookmark: (chapter: number, verse: number, pageNumber?: number) => boolean;
  removeBookmark: (verseKey: string) => void;
  isBookmarked: (verseKey: string) => boolean;
  isPageBookmarked: (pageNumber: number, verseKeysOnPage?: readonly string[]) => boolean;
  cycleMemo: (verseKey: string) => AyahMemoStatus;
  getMemo: (verseKey: string) => AyahMemoStatus;
  clear: () => void;
}

const ORDER: readonly AyahMemoStatus[] = ['new', 'learning', 'memorized'];

export const useBookmarks = create<BookmarksState>()(
  persist(
    (set, get) => ({
      items: [],
      memos: {},
      toggleBookmark: (chapter, verse, pageNumber) => {
        const safeVerse = Math.max(1, verse || 1);
        const verseKey = `${chapter}:${safeVerse}`;
        const existing = get().items.some((item) => item.verseKey === verseKey);
        if (existing) {
          set((s) => ({ items: s.items.filter((item) => item.verseKey !== verseKey) }));
          return false;
        }
        const entry: BookmarkItem = {
          verseKey,
          chapter,
          verse: safeVerse,
          ...(pageNumber && pageNumber >= 1 ? { pageNumber } : {}),
          createdAt: Date.now(),
        };
        set((s) => ({ items: [entry, ...s.items.filter((i) => i.verseKey !== verseKey)].slice(0, 100) }));
        return true;
      },
      removeBookmark: (verseKey) =>
        set((s) => ({ items: s.items.filter((item) => item.verseKey !== verseKey) })),
      isBookmarked: (verseKey) => get().items.some((item) => item.verseKey === verseKey),
      isPageBookmarked: (pageNumber, verseKeysOnPage) => {
        const { items } = get();
        if (items.length === 0) return false;
        if (items.some((item) => item.pageNumber === pageNumber)) return true;
        if (verseKeysOnPage && verseKeysOnPage.length > 0) {
          const setKeys = new Set(verseKeysOnPage);
          return items.some((item) => setKeys.has(item.verseKey));
        }
        return false;
      },
      cycleMemo: (verseKey) => {
        const current = get().memos[verseKey] ?? 'new';
        const next = ORDER[(ORDER.indexOf(current) + 1) % ORDER.length] ?? 'new';
        set((s) => {
          const nextMemos = { ...s.memos };
          if (next === 'new') delete nextMemos[verseKey];
          else nextMemos[verseKey] = next;
          return { memos: nextMemos };
        });
        return next;
      },
      getMemo: (verseKey) => get().memos[verseKey] ?? 'new',
      clear: () => set({ items: [], memos: {} }),
    }),
    {
      name: 'jariya.bookmarks',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ items: s.items, memos: s.memos }),
    },
  ),
);
