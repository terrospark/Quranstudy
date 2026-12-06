import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import type { Query, QueryClient, QueryKey } from '@tanstack/react-query';
import type { PersistQueryClientOptions } from '@tanstack/react-query-persist-client';
import * as Updates from 'expo-updates';
import { dateInTimeZone } from './dates';
import type { DailyPortionState } from './types';

/**
 * What the tabs show at launch, saved on the phone so a cold start paints the last answers at once
 * and refreshes them behind. Only these: the Quran pages, audio and search are large, and have
 * their own caches.
 */
const SAVED = new Set([
  'me',
  'chapters',
  'juzs',
  'daily-portion',
  'daily-portion-history',
  'reflection',
  'reading-stats',
  'hifz',
  'hifz-due',
  'hifz-summary',
  'reviews-due',
  'quran-lessons',
  'quran-lesson-progress',
  'quran-lesson-unlocked',
  'vocab-summary',
  'verse-range',
]);

export function isSaved(key: QueryKey): boolean {
  const [head, second] = key;
  if (typeof head !== 'string') return false;
  // Root of the Day, not the root catalogue.
  if (head === 'roots') return second === 'day';
  return SAVED.has(head);
}

const shouldDehydrateQuery = (query: Query): boolean =>
  query.state.status === 'success' && isSaved(query.queryKey);

/** A week: past that, a cold start loads afresh. */
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** Bump when a saved answer's parsed shape changes in a way that would break an older copy. */
const CACHE_SCHEMA = 1;

/**
 * Each app update starts with an empty cache, so a new release never reads answers parsed by an
 * older one. A dev build (no update id) keeps its cache across reloads.
 */
export function cacheBuster(): string {
  return `${CACHE_SCHEMA}:${Updates.runtimeVersion ?? ''}:${Updates.updateId ?? 'embedded'}`;
}

export const STORAGE_KEY = 'jariya.query-cache';

export const persister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: STORAGE_KEY,
  // Cache events come in bursts at launch; save at most once a second.
  throttleTime: 1000,
});

export const persistOptions: Omit<PersistQueryClientOptions, 'queryClient'> = {
  persister,
  maxAge: MAX_AGE_MS,
  buster: cacheBuster(),
  dehydrateOptions: { shouldDehydrateQuery },
};

/**
 * A saved Daily Portion from an earlier day would show yesterday's ticks until the refetch lands:
 * drop it, and let Today wait for the real one. Runs once the saved cache is restored.
 */
export function dropPastDays(qc: QueryClient, now: Date = new Date()): void {
  for (const q of qc.getQueryCache().findAll({ queryKey: ['daily-portion'] })) {
    const state = q.state.data as DailyPortionState | undefined;
    if (!state) continue;
    if (state.today?.date !== dateInTimeZone(state.settings?.timezone, now)) {
      qc.removeQueries({ queryKey: q.queryKey, exact: true });
    }
  }
}

/** Signing out: the next person on a shared phone must not see the last one's data at launch. */
export function forgetSavedCache(): Promise<void> {
  return Promise.resolve(persister.removeClient());
}
