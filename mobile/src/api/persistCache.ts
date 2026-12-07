import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import type { Query, QueryClient, QueryKey } from '@tanstack/react-query';
import type { PersistedClient, Persister, PersistQueryClientOptions } from '@tanstack/react-query-persist-client';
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

/** A week: past that, a cold start loads afresh. */
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * A reciter's list of ayah audio for one surah (file addresses and word timings, not the audio).
 * Play needs it before any sound, so the few most recent are saved too; see keepRecentAudioLists.
 */
function isAudioList(key: QueryKey): boolean {
  return key[0] === 'recitation' || key[0] === 'chapter-recitation';
}

/** How many recitation lists are kept on the phone, newest first. */
export const AUDIO_LISTS_MAX = 4;
/**
 * Their size together, as saved text. The whole cache is one AsyncStorage entry, read in full at
 * every launch; the longest surah's list with its word timings is about 300 KB.
 */
export const AUDIO_LISTS_MAX_CHARS = 400_000;

const shouldDehydrateQuery = (query: Query): boolean => {
  if (query.state.status !== 'success') return false;
  const key = query.queryKey;
  if (isSaved(key)) return true;
  // The reciter catalogue is small; it refreshes behind once a day.
  if (key[0] === 'reciters') return true;
  // An empty list is asked for again, not remembered.
  return isAudioList(key) && Array.isArray(query.state.data) && query.state.data.length > 0;
};

/**
 * The saved cache with only the most recent recitation lists: at most AUDIO_LISTS_MAX of them,
 * AUDIO_LISTS_MAX_CHARS together, none older than a week. Everything else is kept as it is.
 */
export function keepRecentAudioLists(client: PersistedClient, now = Date.now()): PersistedClient {
  const queries = client.clientState.queries;
  const lists = queries
    .filter((q) => isAudioList(q.queryKey))
    .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt);
  if (lists.length === 0) return client;
  const kept = new Set<string>();
  let chars = 0;
  for (const q of lists) {
    if (kept.size >= AUDIO_LISTS_MAX) break;
    if (now - q.state.dataUpdatedAt > MAX_AGE_MS) break;
    const size = JSON.stringify(q.state.data)?.length ?? 0;
    if (chars + size > AUDIO_LISTS_MAX_CHARS) continue;
    chars += size;
    kept.add(q.queryHash);
  }
  return {
    ...client,
    clientState: {
      ...client.clientState,
      queries: queries.filter((q) => !isAudioList(q.queryKey) || kept.has(q.queryHash)),
    },
  };
}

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

const storagePersister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: STORAGE_KEY,
  // Cache events come in bursts at launch; save at most once a second.
  throttleTime: 1000,
});

export const persister: Persister = {
  ...storagePersister,
  persistClient: (client) => storagePersister.persistClient(keepRecentAudioLists(client)),
};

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
