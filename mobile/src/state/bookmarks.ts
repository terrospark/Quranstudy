import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type AyahMemoStatus = 'new' | 'learning' | 'memorized';
export type AyahMemoConfidence = 'hard' | 'good' | 'easy';

export interface AyahMemoDetail {
  verseKey: string;
  chapter: number;
  status: AyahMemoStatus;
  /** Target and completed Hifz repetition count (e.g., 5/10 reps). */
  repsCompleted: number;
  repsTarget: 3 | 5 | 10 | 20;
  /** Spaced-repetition review count & last confidence rating. */
  reviewsCount: number;
  confidence: AyahMemoConfidence | null;
  lastReviewedAt: number | null;
  nextReviewAt: number | null;
  updatedAt: number;
}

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
  /** Rich per-ayah Hifz tracking metrics (repetitions, confidence, spaced review intervals). */
  memoDetails: Record<string, AyahMemoDetail>;
  toggleBookmark: (chapter: number, verse: number, pageNumber?: number) => boolean;
  removeBookmark: (verseKey: string) => void;
  isBookmarked: (verseKey: string) => boolean;
  isPageBookmarked: (pageNumber: number, verseKeysOnPage?: readonly string[]) => boolean;
  cycleMemo: (verseKey: string) => AyahMemoStatus;
  setMemoStatus: (verseKey: string, status: AyahMemoStatus) => void;
  getMemo: (verseKey: string) => AyahMemoStatus;
  getMemoDetail: (verseKey: string) => AyahMemoDetail;
  incrementMemoRep: (verseKey: string, delta?: number) => AyahMemoDetail;
  setMemoRepsTarget: (verseKey: string, target: 3 | 5 | 10 | 20) => void;
  recordMemoReview: (verseKey: string, confidence: AyahMemoConfidence) => AyahMemoDetail;
  getChapterMemoStats: (chapter: number) => { learning: number; memorized: number; totalTracked: number };
  clear: () => void;
}

const ORDER: readonly AyahMemoStatus[] = ['new', 'learning', 'memorized'];
const DAY_MS = 24 * 60 * 60 * 1000;

function chapterFromKey(verseKey: string): number {
  return Number(verseKey.split(':')[0]) || 1;
}

function defaultMemoDetail(verseKey: string, status: AyahMemoStatus = 'new'): AyahMemoDetail {
  return {
    verseKey,
    chapter: chapterFromKey(verseKey),
    status,
    repsCompleted: 0,
    repsTarget: 10,
    reviewsCount: 0,
    confidence: null,
    lastReviewedAt: null,
    nextReviewAt: null,
    updatedAt: Date.now(),
  };
}

function computeNextReviewAt(reviewsCount: number, confidence: AyahMemoConfidence): number {
  const now = Date.now();
  if (confidence === 'hard') return now + DAY_MS; // 1 day
  if (confidence === 'good') {
    const days = Math.min(14, Math.max(2, reviewsCount * 2));
    return now + days * DAY_MS;
  }
  const days = Math.min(30, Math.max(4, reviewsCount * 4));
  return now + days * DAY_MS;
}

export const useBookmarks = create<BookmarksState>()(
  persist(
    (set, get) => ({
      items: [],
      memos: {},
      memoDetails: {},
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
      setMemoStatus: (verseKey, next) => {
        set((s) => {
          const nextMemos = { ...s.memos };
          const nextDetails = { ...s.memoDetails };
          const prevDetail = nextDetails[verseKey] ?? defaultMemoDetail(verseKey, next);
          if (next === 'new') {
            delete nextMemos[verseKey];
            nextDetails[verseKey] = { ...prevDetail, status: 'new', updatedAt: Date.now() };
          } else {
            nextMemos[verseKey] = next;
            const autoNextReview =
              next === 'memorized' && !prevDetail.nextReviewAt
                ? Date.now() + 2 * DAY_MS
                : prevDetail.nextReviewAt;
            nextDetails[verseKey] = {
              ...prevDetail,
              status: next,
              nextReviewAt: autoNextReview,
              updatedAt: Date.now(),
            };
          }
          return { memos: nextMemos, memoDetails: nextDetails };
        });
      },
      cycleMemo: (verseKey) => {
        const current = get().memos[verseKey] ?? 'new';
        const next = ORDER[(ORDER.indexOf(current) + 1) % ORDER.length] ?? 'new';
        get().setMemoStatus(verseKey, next);
        return next;
      },
      getMemo: (verseKey) => get().memos[verseKey] ?? 'new',
      getMemoDetail: (verseKey) => {
        const status = get().memos[verseKey] ?? 'new';
        const detail = get().memoDetails[verseKey];
        if (detail) return { ...detail, status };
        return defaultMemoDetail(verseKey, status);
      },
      incrementMemoRep: (verseKey, delta = 1) => {
        const current = get().getMemoDetail(verseKey);
        const nextReps = Math.max(0, current.repsCompleted + delta);
        // Automatically promote 'new' -> 'learning' on first repetition, or 'learning' -> 'memorized' on reaching target
        const nextStatus: AyahMemoStatus =
          current.status === 'new' && nextReps > 0
            ? (nextReps >= current.repsTarget ? 'memorized' : 'learning')
            : current.status === 'learning' && nextReps >= current.repsTarget
              ? 'memorized'
              : current.status;
        const updated: AyahMemoDetail = {
          ...current,
          status: nextStatus,
          repsCompleted: nextReps,
          nextReviewAt:
            nextStatus === 'memorized' && !current.nextReviewAt
              ? Date.now() + 2 * DAY_MS
              : current.nextReviewAt,
          updatedAt: Date.now(),
        };
        set((s) => {
          const nextMemos = { ...s.memos };
          if (nextStatus === 'new') delete nextMemos[verseKey];
          else nextMemos[verseKey] = nextStatus;
          return {
            memos: nextMemos,
            memoDetails: { ...s.memoDetails, [verseKey]: updated },
          };
        });
        return updated;
      },
      setMemoRepsTarget: (verseKey, target) => {
        const current = get().getMemoDetail(verseKey);
        const updated: AyahMemoDetail = {
          ...current,
          repsTarget: target,
          updatedAt: Date.now(),
        };
        set((s) => ({
          memoDetails: { ...s.memoDetails, [verseKey]: updated },
        }));
      },
      recordMemoReview: (verseKey, confidence) => {
        const current = get().getMemoDetail(verseKey);
        const nextReviews = current.reviewsCount + 1;
        const nextStatus: AyahMemoStatus =
          confidence === 'hard'
            ? (current.status === 'new' ? 'learning' : current.status)
            : 'memorized';
        const updated: AyahMemoDetail = {
          ...current,
          status: nextStatus,
          reviewsCount: nextReviews,
          confidence,
          lastReviewedAt: Date.now(),
          nextReviewAt: computeNextReviewAt(nextReviews, confidence),
          updatedAt: Date.now(),
        };
        set((s) => {
          const nextMemos = { ...s.memos, [verseKey]: nextStatus };
          return {
            memos: nextMemos,
            memoDetails: { ...s.memoDetails, [verseKey]: updated },
          };
        });
        return updated;
      },
      getChapterMemoStats: (chapter) => {
        const { memos } = get();
        const prefix = `${chapter}:`;
        let learning = 0;
        let memorized = 0;
        for (const [k, st] of Object.entries(memos)) {
          if (!k.startsWith(prefix)) continue;
          if (st === 'learning') learning++;
          else if (st === 'memorized') memorized++;
        }
        return { learning, memorized, totalTracked: learning + memorized };
      },
      clear: () => set({ items: [], memos: {}, memoDetails: {} }),
    }),
    {
      name: 'jariya.bookmarks',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ items: s.items, memos: s.memos, memoDetails: s.memoDetails }),
    },
  ),
);
