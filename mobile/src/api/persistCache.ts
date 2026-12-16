import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import type { Query, QueryClient, QueryKey } from '@tanstack/react-query';
import type { PersistedClient, Persister, PersistQueryClientOptions } from '@tanstack/react-query-persist-client';
import * as Updates from 'expo-updates';
import { isDownloadedFile } from '../audio/downloads/store';
import { dateInTimeZone } from './dates';
import quranMeta from './quranMeta.json';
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
  // The Al-Fatihah journey and the teacher's feed feed Today's cards; lessons and sessions are not kept.
  if (head === 'teacher') return second === 'journey' || second === 'feed';
  return SAVED.has(head);
}

/** A week: past that, a cold start loads afresh. */
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * An answer nothing on screen is using is dropped from memory after five minutes by default, and
 * the copy on the phone is rewritten from memory, so it was lost there too: a screen opened once
 * and left would load afresh at the next launch. Saved answers stay in memory as long as they
 * may stay on the phone.
 */
export function keepSavedAnswers(qc: QueryClient): void {
  for (const head of SAVED) qc.setQueryDefaults([head], { gcTime: MAX_AGE_MS });
  qc.setQueryDefaults(['roots', 'day'], { gcTime: MAX_AGE_MS });
  qc.setQueryDefaults(['teacher', 'journey'], { gcTime: MAX_AGE_MS });
  qc.setQueryDefaults(['teacher', 'feed'], { gcTime: MAX_AGE_MS });
}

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
  if (!isAudioList(key) || !Array.isArray(query.state.data)) return false;
  const list = query.state.data as { url?: string }[];
  // An empty list is asked for again, not remembered. A downloaded surah's list is kept with its
  // files and dated there: saved here it would be dated by this launch and could outlive 7 days.
  return list.length > 0 && !isDownloadedFile(list[0]?.url);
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
 * older one. A development run keeps its cache across reloads.
 */
export function cacheBuster(): string {
  // Expo Go hands every launch a new update id, which emptied the cache each time it opened.
  const update = __DEV__ ? 'dev' : (Updates.updateId ?? 'embedded');
  return `${CACHE_SCHEMA}:${Updates.runtimeVersion ?? ''}:${update}`;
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

const VERSE_COUNTS: number[] = (quranMeta as { chapters: { verses_count: number }[] }).chapters.map((c) => c.verses_count);

/** The ayah after `key`, wrapping from the end of the Quran to 1:1 (as the server's nextPosition). */
function nextKey(key: string): string | null {
  const [surah, verse] = key.split(':').map(Number);
  const count = VERSE_COUNTS[surah - 1];
  if (!count || !(verse >= 1 && verse <= count)) return null;
  if (verse < count) return `${surah}:${verse + 1}`;
  return surah < VERSE_COUNTS.length ? `${surah + 1}:1` : '1:1';
}

/**
 * A saved Daily Portion from an earlier day, as the server will answer for `date`: no ayah ticked
 * yet. An unfinished portion carries over unchanged; a finished one moves on by the same number
 * of ayat. Null when that cannot be worked out here (a finished portion counted in pages).
 */
export function portionForNewDay(state: DailyPortionState, date: string): DailyPortionState | null {
  const today = { date, amountDone: 0, completed: false };
  const p = state.portion;
  if (!p) return state.portionError ? null : { ...state, today };
  if (!state.today.completed) return { ...state, today, portion: { ...p, done: [], remaining: p.total } };
  if (state.settings?.unit !== 'ayahs') return null;
  const keys: string[] = [];
  let cur = nextKey(p.to);
  for (let i = 0; i < Math.max(1, Math.floor(state.settings.amount)); i++) {
    if (!cur) return null;
    keys.push(cur);
    cur = nextKey(cur);
  }
  const portion = { from: keys[0], to: keys[keys.length - 1], keys, total: keys.length, done: [], remaining: keys.length };
  return { ...state, today, portion };
}

/**
 * A saved Daily Portion from an earlier day would show yesterday's ticks until the refetch lands.
 * Today opens on the new day's portion instead, worked out here; the server's answer replaces it.
 * Where it cannot be worked out the saved one is dropped and Today waits. Runs once the saved
 * cache is restored.
 */
export function dropPastDays(qc: QueryClient, now: Date = new Date()): void {
  for (const q of qc.getQueryCache().findAll({ queryKey: ['daily-portion'] })) {
    const state = q.state.data as DailyPortionState | undefined;
    if (!state) continue;
    const date = dateInTimeZone(state.settings?.timezone, now);
    if (state.today?.date === date) continue;
    const next = state.today ? portionForNewDay(state, date) : null;
    // The old save time is kept, so the query still counts as stale and refetches at once.
    if (next) qc.setQueryData(q.queryKey, next, { updatedAt: q.state.dataUpdatedAt });
    else qc.removeQueries({ queryKey: q.queryKey, exact: true });
  }
}

/** Signing out: the next person on a shared phone must not see the last one's data at launch. */
export function forgetSavedCache(): Promise<void> {
  return Promise.resolve(persister.removeClient());
}
