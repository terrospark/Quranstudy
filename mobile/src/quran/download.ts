import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Network from 'expo-network';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { ApiError } from '../api/client';
import { fetchPage } from '../api/pageVerses';
import { useReaderSettings } from '../features/reader/readerSettings';
import { connection } from '../platform/connection';
import { canSavePages, forgetPageIndex, PAGE_MAX_AGE_MS, PAGE_REFRESH_MS, pagesOlderThan, removeOtherTranslations, writePage } from './pageFiles';

/**
 * Keeps the whole Quran's text on the phone, so the Mushaf and Study open without the network. It
 * starts by itself on Wi-Fi, carries on from the pages already there, and fetches each page again
 * before it is too old to use. It holds the text and one translation, not the page fonts.
 *
 * It is built only from the server's Content Sync copy, as Quran Foundation's terms ask. While the
 * server has none, pages are still read and kept for the week as they are opened, but not collected.
 */

export const QURAN_PAGES = 604;
const ALL_PAGES: readonly number[] = Array.from({ length: QURAN_PAGES }, (_, i) => i + 1);
const LANES = 2;
/**
 * Between one request and the next, whichever lane sends it. The API allows 600 a minute for all the
 * phones behind one Wi-Fi, and this takes at most 120, so four can download together and still read.
 * Not slower: a Learner who opens the app for a minute a day must get pages faster than they expire.
 */
const GAP_MS = 500;
const FAILURES_ALLOWED = 3;
const BACKOFF_MIN_MS = 5 * 60_000;
const BACKOFF_MAX_MS = 60 * 60_000;
/** The first screens have the connection to themselves; the spread keeps phones from asking together. */
const START_DELAY_MS = 4_000;
const START_SPREAD_MS = 10_000;

/** 'idle' also covers finished, and stopped by the Learner. */
export type QuranDownloadStatus = 'idle' | 'running' | 'waitingForWifi' | 'offline' | 'paused';

interface QuranDownloadState {
  /** False once the Learner cancels or clears it, so it does not start again by itself. */
  wanted: boolean;
  /** Pages on the phone and in date, in the Learner's translation. */
  saved: number;
  status: QuranDownloadStatus;
}

export const useQuranDownload = create<QuranDownloadState>()(
  persist((): QuranDownloadState => ({ wanted: true, saved: 0, status: 'idle' }), {
    name: 'jariya-quran-download',
    storage: createJSONStorage(() => AsyncStorage),
    partialize: (s) => ({ wanted: s.wanted }) as QuranDownloadState,
  }),
);

const setStatus = (status: QuranDownloadStatus) => useQuranDownload.setState({ status });
const translation = () => useReaderSettings.getState().translationId;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
/** Parsing and writing a page waits for a quiet moment, so it never lands in the middle of a scroll. */
const quiet = () => new Promise<void>((resolve) => {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(() => resolve(), { timeout: 2_000 });
  else resolve();
});

/** Counts what is on the phone again. */
export function countSavedPages(): void {
  useQuranDownload.setState({ saved: QURAN_PAGES - pagesOlderThan(PAGE_MAX_AGE_MS, ALL_PAGES, translation()).length });
}

/** The pass under way, and the one place it can be stopped. */
let pass: { controller: AbortController; done: Promise<void> } | null = null;
let again = false;
/** Set by "Download now": until this set is complete or stopped, mobile data will do. */
let anyConnection = false;
let notBefore = 0;
let backoff = BACKOFF_MIN_MS;
let retry: ReturnType<typeof setTimeout> | null = null;

function pause(): void {
  notBefore = Date.now() + backoff;
  if (retry) clearTimeout(retry);
  retry = setTimeout(() => void saveQuran(), backoff);
  backoff = Math.min(backoff * 2, BACKOFF_MAX_MS);
}

/** Pages to fetch: those with nothing usable first, then those due a refresh. */
function pagesToFetch(translationId: number): number[] {
  const missing = pagesOlderThan(PAGE_MAX_AGE_MS, ALL_PAGES, translationId);
  const have = new Set(missing);
  return [...missing, ...pagesOlderThan(PAGE_REFRESH_MS, ALL_PAGES, translationId).filter((p) => !have.has(p))];
}

async function runPass(signal: AbortSignal): Promise<QuranDownloadStatus> {
  const translationId = translation();
  const pages = pagesToFetch(translationId);
  let stopped: QuranDownloadStatus | null = null;
  let failures = 0;
  let next = 0;
  let nextAt = 0;
  const over = () => stopped !== null || signal.aborted;

  const lane = async () => {
    while (!over() && next < pages.length) {
      const page = pages[next++];
      const now = Date.now();
      const at = Math.max(now, nextAt);
      nextAt = at + GAP_MS;
      if (at > now) await wait(at - now);
      if (over()) return;
      // iOS is about to freeze the app; coming back starts a new pass.
      if (AppState.currentState === 'background') { stopped ??= 'idle'; return; }
      if (translation() !== translationId) { again = true; stopped ??= 'idle'; return; }
      // The reader may have opened, and so saved, this page meanwhile.
      if (pagesOlderThan(PAGE_REFRESH_MS, [page], translationId).length === 0) continue;
      const link = await connection();
      if (link === 'offline') { stopped ??= 'offline'; return; }
      if (link === 'cellular' && !anyConnection) { stopped ??= 'waitingForWifi'; return; }
      try {
        const { verses, synced } = await fetchPage(page, translationId, undefined, signal);
        if (over()) return;
        if (!synced) { stopped ??= 'paused'; return; }
        await quiet();
        if (signal.aborted) return;
        // A page that cannot be written means a full phone: asking for more would only waste data.
        if (!(await writePage(page, translationId, verses))) { stopped ??= 'paused'; return; }
        failures = 0;
        useQuranDownload.setState({ saved: QURAN_PAGES - pagesOlderThan(PAGE_MAX_AGE_MS, ALL_PAGES, translationId).length });
      } catch (error) {
        if (over()) return;
        failures += 1;
        if ((error instanceof ApiError && error.status === 429) || failures >= FAILURES_ALLOWED) stopped ??= 'paused';
      }
    }
  };
  await Promise.all(Array.from({ length: LANES }, lane));

  if (signal.aborted) return 'idle';
  if (stopped) return stopped;
  const left = pagesToFetch(translationId).length;
  if (left > 0) return 'paused';
  removeOtherTranslations(translationId);
  return 'idle';
}

/** Fetches what is missing or old. Safe to call at any time: it joins a pass already running. */
export async function saveQuran(): Promise<void> {
  if (!canSavePages()) return;
  if (pass) {
    again = true;
    return pass.done;
  }
  if (!useQuranDownload.getState().wanted || Date.now() < notBefore) return;
  const controller = new AbortController();
  const done = (async () => {
    // Never inside the caller's render or tap.
    await Promise.resolve();
    let status: QuranDownloadStatus = 'idle';
    do {
      again = false;
      // iOS may have cleared some of the folder since the last look.
      forgetPageIndex();
      countSavedPages();
      setStatus('running');
      try {
        status = await runPass(controller.signal);
      } catch {
        status = 'paused';
      }
    } while (again && status !== 'paused' && !controller.signal.aborted);
    if (status === 'paused') pause();
    else if (status === 'idle') backoff = BACKOFF_MIN_MS;
    // Leaving the app ends a pass, not what the Learner asked for: coming back carries on.
    if (pagesToFetch(translation()).length === 0) anyConnection = false;
    setStatus(status);
  })();
  pass = { controller, done };
  try {
    await done;
  } finally {
    pass = null;
  }
}

/** The Learner asked for it: start now, on whatever connection there is. */
export async function downloadQuranNow(): Promise<void> {
  // A pass being cancelled cannot be joined: let it finish, then start afresh.
  if (pass?.controller.signal.aborted) await pass.done;
  useQuranDownload.setState({ wanted: true });
  anyConnection = true;
  notBefore = 0;
  return saveQuran();
}

/** Stops, and stays stopped until the Learner asks for it again. The pages already saved are kept. */
export async function stopQuranDownload(): Promise<void> {
  useQuranDownload.setState({ wanted: false });
  anyConnection = false;
  if (retry) clearTimeout(retry);
  retry = null;
  const running = pass;
  running?.controller.abort();
  await running?.done;
}

const settled = (store: { persist: { hasHydrated: () => boolean; onFinishHydration: (fn: () => void) => () => void } }) =>
  new Promise<void>((resolve) => {
    if (store.persist.hasHydrated()) resolve();
    else store.persist.onFinishHydration(() => resolve());
  });

let started = false;

/** Called once the first screen can be drawn. */
export function startQuranDownload(): void {
  if (started || !canSavePages()) return;
  started = true;
  void (async () => {
    // The Learner's own choices first: whether they stopped it, and which translation they read.
    await Promise.all([settled(useQuranDownload), settled(useReaderSettings)]);
    await wait(START_DELAY_MS + Math.random() * START_SPREAD_MS);
    await quiet();
    // Also drops pages past their six days, for a Learner who has stopped the download.
    countSavedPages();
    AppState.addEventListener('change', (state) => {
      if (state === 'active') void saveQuran();
    });
    useReaderSettings.subscribe((now, before) => {
      if (now.translationId === before.translationId) return;
      // Mobile data was agreed to for the other set.
      anyConnection = false;
      void saveQuran();
    });
    try {
      Network.addNetworkStateListener((n) => {
        const { status } = useQuranDownload.getState();
        if (n.isConnected && (status === 'offline' || status === 'waitingForWifi')) void saveQuran();
      });
    } catch {
      // No network events on this platform: the next return to the app resumes instead.
    }
    await saveQuran();
  })();
}

/** For tests only. */
export function __resetQuranDownloadForTests(): void {
  if (retry) clearTimeout(retry);
  retry = null;
  pass?.controller.abort();
  pass = null;
  again = false;
  anyConnection = false;
  notBefore = 0;
  backoff = BACKOFF_MIN_MS;
  started = false;
  useQuranDownload.setState({ wanted: true, saved: 0, status: 'idle' });
}
