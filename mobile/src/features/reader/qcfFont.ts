import { useEffect, useState, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import * as Font from 'expo-font';
import { isIntactFont } from './fontIntegrity';
import { loadQcfFontOnWeb, saveDataOrSlow } from './qcfWebCache';

/**
 * On-demand loader & 7-day disk cache for KFGQPC QCF V2 page fonts (`p1.ttf` .. `p604.ttf`).
 *
 * Each Madinah Mushaf page has its own font encoding master calligrapher Uthman Taha's exact
 * ligatures and kashidas for every line of that page. Fonts are fetched directly from the
 * official Quran Foundation CDN (no secrets, no bundled Quran database) and cached in the OS
 * cache directory for at most 7 days to honour Jariya's cache-TTL rule.
 *
 * Pages never block on a font download: while a page font loads (or when offline), the reader
 * renders immediately in the bundled `UthmanicHafs` face and upgrades seamlessly once ready.
 */

export const QCF_PAGE_MIN = 1;
export const QCF_PAGE_MAX = 604;
/** Fonts are cached on disk for at most 7 days. */
export const QCF_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const QCF_CDN_BASE = 'https://verses.quran.foundation/fonts/quran/hafs/v2/ttf';

export type QcfFontStatus = 'idle' | 'loading' | 'loaded' | 'error';

/** Registered fontFamily name for a printed page (`QCF2P001` .. `QCF2P604`). */
export function qcfFontFamily(pageNumber: number): string {
  return `QCF2P${String(pageNumber).padStart(3, '0')}`;
}

/** Official Quran Foundation CDN URL for a QCF V2 page font. */
export function qcfFontUrl(pageNumber: number): string {
  return `${QCF_CDN_BASE}/p${pageNumber}.ttf`;
}

function isValidPage(pageNumber: number): boolean {
  return Number.isInteger(pageNumber) && pageNumber >= QCF_PAGE_MIN && pageNumber <= QCF_PAGE_MAX;
}

const statuses = new Map<number, QcfFontStatus>();
/** Failed attempts in a row per page, for backing off retries. */
const failures = new Map<number, number>();
const FIRST_RETRY_MS = 5_000;
const MAX_RETRY_MS = 5 * 60_000;

/** How long a page waits before its font is tried again: 5 s, 10 s, 20 s … up to 5 minutes. */
export function retryDelayMs(pageNumber: number): number {
  const failed = failures.get(pageNumber) ?? 1;
  return Math.min(MAX_RETRY_MS, FIRST_RETRY_MS * 2 ** Math.max(0, failed - 1));
}
const inFlight = new Map<number, Promise<boolean>>();
const listeners = new Map<number, Set<() => void>>();

function emit(pageNumber: number) {
  listeners.get(pageNumber)?.forEach((fn) => fn());
}

let cachedStats: OfflineMushafStats | null = null;
let statsDirty = true;

function invalidateOfflineStats() {
  statsDirty = true;
}

function setStatus(pageNumber: number, status: QcfFontStatus) {
  if (statuses.get(pageNumber) === status) return;
  statuses.set(pageNumber, status);
  if (status === 'loaded') invalidateOfflineStats();
  emit(pageNumber);
}

export function getQcfFontStatus(pageNumber: number): QcfFontStatus {
  if (!isValidPage(pageNumber)) return 'idle';
  const existing = statuses.get(pageNumber);
  if (existing) return existing;
  const family = qcfFontFamily(pageNumber);
  try {
    if (typeof Font.isLoaded === 'function' && Font.isLoaded(family)) {
      statuses.set(pageNumber, 'loaded');
      return 'loaded';
    }
  } catch {
    // Ignore in environments without a native font registry.
  }
  return 'idle';
}

function subscribePage(pageNumber: number, listener: () => void): () => void {
  let set = listeners.get(pageNumber);
  if (!set) {
    set = new Set();
    listeners.set(pageNumber, set);
  }
  set.add(listener);
  return () => {
    set?.delete(listener);
    if (set?.size === 0) listeners.delete(pageNumber);
  };
}

interface FsModule {
  Directory: new (...uris: unknown[]) => {
    exists: boolean;
    create: (opts?: { intermediates?: boolean; idempotent?: boolean }) => void;
    delete?: () => void;
    list?: () => { name?: string; size?: number | null }[];
  };
  File: {
    new (...uris: unknown[]): {
      exists: boolean;
      uri: string;
      size?: number;
      modificationTime?: number | null;
      delete?: () => void;
      write?: (content: string) => void;
      text?: () => Promise<string>;
      bytes?: () => Promise<Uint8Array>;
    };
    downloadFileAsync: (url: string, destination: unknown, options?: { idempotent?: boolean }) => Promise<{ uri: string }>;
  };
  Paths: { cache: unknown };
}

function loadFsModule(): FsModule | null {
  try {
    // Lazy require keeps jest suites that do not mock expo-file-system cleanly isolated.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-file-system') as Partial<FsModule>;
    if (mod?.Directory && mod?.File && mod?.Paths?.cache) return mod as FsModule;
  } catch {
    // Unavailable (e.g. web or unmocked test harness).
  }
  return null;
}

async function resolveNativeFontUri(pageNumber: number): Promise<string> {
  const url = qcfFontUrl(pageNumber);
  const fs = loadFsModule();
  if (!fs) return url;

  const dir = new fs.Directory(fs.Paths.cache, 'qcf-v2');
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  const target = new fs.File(dir, `p${pageNumber}.ttf`);
  const modTime = target.modificationTime ?? 0;
  // modificationTime may be seconds or ms depending on platform; normalize to ms.
  const modTimeMs = modTime > 0 && modTime < 1e12 ? modTime * 1000 : modTime;
  const fresh = target.exists
    && (target.size ?? 0) > 1024
    && (modTimeMs === 0 || Date.now() - modTimeMs < QCF_CACHE_TTL_MS);

  // A saved copy is used only if it is still a whole font; a damaged one is thrown away and fetched again.
  if (fresh && await isWholeFontFile(target)) return target.uri;

  // Only a download waits its turn; a page already saved has opened by now.
  await waitForOpenPage(pageNumber);
  const downloaded = await fs.File.downloadFileAsync(url, target, { idempotent: true });
  if (!(await isWholeFontFile(new fs.File(dir, `p${pageNumber}.ttf`)))) {
    try { target.delete?.(); } catch { /* nothing to remove */ }
    pagesOnDisk = null;
    throw new Error(`QCF page font ${pageNumber} failed its integrity check`);
  }
  return downloaded.uri;
}

/** Reads the file back and verifies it; a platform that cannot hand over the bytes is trusted as before. */
async function isWholeFontFile(file: { bytes?: () => Promise<Uint8Array> }): Promise<boolean> {
  if (typeof file.bytes !== 'function') return true;
  try {
    return isIntactFont(await file.bytes());
  } catch {
    return false;
  }
}

/** The longest a page waits with no download finishing, so one that stalls cannot hold them all. */
const OPEN_PAGE_FIRST_MS = 8000;
/** The page being read. Its font has the connection to itself until it is in. */
let openPage: number | null = null;
const behindOpenPage = new Set<() => void>();

function wakeWaitingPages() {
  for (const check of [...behindOpenPage]) check();
}

/** Resolves when `pageNumber` may download: the open page goes first, then the next two in turn, then the rest. */
async function waitForOpenPage(pageNumber: number): Promise<void> {
  // The pages of the list ask before the pager has said which one is open; let it speak first.
  await Promise.resolve();
  const blocked = () => {
    if (openPage === null) return false;
    for (const ahead of [openPage, openPage + 1, openPage + 2]) {
      if (ahead === pageNumber) return false;
      if (inFlight.has(ahead)) return true;
    }
    return false;
  };
  if (!blocked()) return;
  await new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      behindOpenPage.delete(check);
      resolve();
    };
    const check = () => {
      if (!blocked()) return done();
      clearTimeout(timer);
      timer = setTimeout(done, OPEN_PAGE_FIRST_MS);
    };
    let timer = setTimeout(done, OPEN_PAGE_FIRST_MS);
    behindOpenPage.add(check);
  });
}

/**
 * Ensures the QCF V2 font for `pageNumber` is downloaded (if needed) and registered with
 * `expo-font`. Concurrent calls for the same page share one in-flight promise.
 */
export function ensureQcfFont(pageNumber: number): Promise<boolean> {
  if (!isValidPage(pageNumber)) return Promise.resolve(false);
  if (getQcfFontStatus(pageNumber) === 'loaded') return Promise.resolve(true);

  const pending = inFlight.get(pageNumber);
  if (pending) return pending;

  const family = qcfFontFamily(pageNumber);
  setStatus(pageNumber, 'loading');

  const task = (async () => {
    try {
      if (Platform.OS === 'web') {
        // Browser: QF bytes kept at most 7 days in our own Cache Storage (qcfWebCache.ts).
        await waitForOpenPage(pageNumber);
        await loadQcfFontOnWeb(family, qcfFontUrl(pageNumber));
      } else {
        const uri = await resolveNativeFontUri(pageNumber);
        await Font.loadAsync({ [family]: uri });
      }
      failures.delete(pageNumber);
      setStatus(pageNumber, 'loaded');
      return true;
    } catch {
      failures.set(pageNumber, (failures.get(pageNumber) ?? 0) + 1);
      setStatus(pageNumber, 'error');
      return false;
    } finally {
      inFlight.delete(pageNumber);
      wakeWaitingPages();
    }
  })();

  inFlight.set(pageNumber, task);
  return task;
}

/**
 * Warms the current page and its immediate neighbours (`p`, `p+1`, `p-1`, `p+2`) so swiping to
 * the next page renders in QCF V2 on the very first frame with zero flash.
 */
export function prefetchQcfFonts(centerPage: number): void {
  if (isValidPage(centerPage)) {
    openPage = centerPage;
    wakeWaitingPages();
  }
  // A browser on Save-Data or a 3G-or-slower connection fetches only the page on screen.
  const candidates =
    Platform.OS === 'web' && saveDataOrSlow()
      ? [centerPage]
      : [centerPage, centerPage + 1, centerPage - 1, centerPage + 2];
  for (const page of candidates) {
    if (isValidPage(page) && getQcfFontStatus(page) === 'idle') {
      void ensureQcfFont(page);
    }
  }
}

/**
 * React hook returning the registered QCF V2 `fontFamily` for `pageNumber` once loaded, or
 * `null` while loading/disabled/offline (callers fall back to `UthmanicHafs`).
 */
export function useQcfPageFont(pageNumber: number, enabled: boolean): string | null {
  const status = useSyncExternalStore(
    (listener) => (enabled && isValidPage(pageNumber) ? subscribePage(pageNumber, listener) : () => {}),
    () => (enabled ? getQcfFontStatus(pageNumber) : 'idle'),
    () => 'idle',
  );

  useEffect(() => {
    if (!enabled || !isValidPage(pageNumber)) return;
    if (status === 'idle') {
      void ensureQcfFont(pageNumber);
      return;
    }
    if (status !== 'error') return;
    // A failed page (usually offline) is tried again after a pause that doubles each time, not
    // straight away: retrying at once loops loading → error → loading and burns the battery.
    const timer = setTimeout(() => void ensureQcfFont(pageNumber), retryDelayMs(pageNumber));
    return () => clearTimeout(timer);
  }, [enabled, pageNumber, status]);

  return enabled && status === 'loaded' ? qcfFontFamily(pageNumber) : null;
}

/**
 * The longest a page waits for its own font before drawing in the stand-in face. Long enough to
 * cover a download on an ordinary connection, so the reader does not see the wrong face first and
 * then watch the page jump; a download that fails ends the wait at once.
 */
export const QCF_HOLD_MS = 2500;

/**
 * True for up to {@link QCF_HOLD_MS} of a page while its QCF font is still loading, so the page
 * appears once in its own face instead of drawing in UthmanicHafs and then jumping when the real
 * font lands. A saved font registers almost at once; only a slow or failed download ends in the
 * stand-in face.
 */
export function useHoldForQcfFont(pageNumber: number, enabled: boolean): boolean {
  const status = useSyncExternalStore(
    (listener) => (enabled && isValidPage(pageNumber) ? subscribePage(pageNumber, listener) : () => {}),
    () => (enabled ? getQcfFontStatus(pageNumber) : 'idle'),
    () => 'idle',
  );
  const [expiredFor, setExpiredFor] = useState<number | null>(null);
  const waiting = enabled && isValidPage(pageNumber) && (status === 'idle' || status === 'loading');
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setExpiredFor(pageNumber), QCF_HOLD_MS);
    return () => clearTimeout(timer);
  }, [pageNumber, waiting]);
  return waiting && expiredFor !== pageNumber;
}

/** Clears in-memory font state; for unit tests only. */
export function __resetQcfFontsForTests(): void {
  statuses.clear();
  failures.clear();
  inFlight.clear();
  openPage = null;
  wakeWaitingPages();
  listeners.clear();
  cachedStats = null;
  statsDirty = true;
  pagesOnDisk = null;
  cancelBatchDownload();
}

/** Cache file for a page: Madani pages keep their original name; other prints add `_m{mushaf}`. */
function cachedPageFileName(pageNumber: number, translationId: number, mushaf: number | null): string {
  return `p${pageNumber}_t${translationId}${mushaf === null ? '' : `_m${mushaf}`}.json`;
}

/**
 * Persists a page's parsed Verse[] payload to disk (`Paths.cache/qcf-v2/pages/p{page}_t{translation}.json`,
 * `…_m{mushaf}.json` for a non-Madani print) so downloaded Mushaf pages work offline across restarts.
 */
export function writeCachedPageVerses(pageNumber: number, translationId: number, verses: unknown, mushaf: number | null = null): void {
  if (!isValidPage(pageNumber) || Platform.OS === 'web') return;
  const fs = loadFsModule();
  if (!fs) return;
  try {
    const dir = new fs.Directory(fs.Paths.cache, 'qcf-v2', 'pages');
    if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
    const file = new fs.File(dir, cachedPageFileName(pageNumber, translationId, mushaf));
    if (typeof file.write === 'function') {
      file.write(JSON.stringify(verses));
    }
  } catch {
    // Non-fatal cache write failure
  }
}

/**
 * Reads a previously cached page's Verse[] payload from disk when offline.
 */
export async function readCachedPageVerses<T>(pageNumber: number, translationId: number, mushaf: number | null = null): Promise<T[] | null> {
  if (!isValidPage(pageNumber) || Platform.OS === 'web') return null;
  const fs = loadFsModule();
  if (!fs) return null;
  try {
    const dir = new fs.Directory(fs.Paths.cache, 'qcf-v2', 'pages');
    if (!dir.exists) return null;
    const file = new fs.File(dir, cachedPageFileName(pageNumber, translationId, mushaf));
    if (!file.exists || typeof file.text !== 'function') return null;
    const modTime = file.modificationTime ?? 0;
    const modTimeMs = modTime > 0 && modTime < 1e12 ? modTime * 1000 : modTime;
    if (modTimeMs > 0 && Date.now() - modTimeMs >= QCF_CACHE_TTL_MS) return null;
    const raw = await file.text();
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as T[]) : null;
  } catch {
    return null;
  }
}

export interface JuzPageRange {
  juz: number;
  startPage: number;
  endPage: number;
  pageCount: number;
}

/** Standard Madinah Mushaf 604-page Juz boundaries (approx. 20 pages per Juz). */
export const JUZ_PAGE_RANGES: readonly JuzPageRange[] = [
  { juz: 1, startPage: 1, endPage: 21, pageCount: 21 },
  { juz: 2, startPage: 22, endPage: 41, pageCount: 20 },
  { juz: 3, startPage: 42, endPage: 61, pageCount: 20 },
  { juz: 4, startPage: 62, endPage: 81, pageCount: 20 },
  { juz: 5, startPage: 82, endPage: 101, pageCount: 20 },
  { juz: 6, startPage: 102, endPage: 120, pageCount: 19 },
  { juz: 7, startPage: 121, endPage: 141, pageCount: 21 },
  { juz: 8, startPage: 142, endPage: 161, pageCount: 20 },
  { juz: 9, startPage: 162, endPage: 181, pageCount: 20 },
  { juz: 10, startPage: 182, endPage: 200, pageCount: 19 },
  { juz: 11, startPage: 201, endPage: 221, pageCount: 21 },
  { juz: 12, startPage: 222, endPage: 241, pageCount: 20 },
  { juz: 13, startPage: 242, endPage: 261, pageCount: 20 },
  { juz: 14, startPage: 262, endPage: 281, pageCount: 20 },
  { juz: 15, startPage: 282, endPage: 301, pageCount: 20 },
  { juz: 16, startPage: 302, endPage: 321, pageCount: 20 },
  { juz: 17, startPage: 322, endPage: 341, pageCount: 20 },
  { juz: 18, startPage: 342, endPage: 361, pageCount: 20 },
  { juz: 19, startPage: 362, endPage: 381, pageCount: 20 },
  { juz: 20, startPage: 382, endPage: 401, pageCount: 20 },
  { juz: 21, startPage: 402, endPage: 421, pageCount: 20 },
  { juz: 22, startPage: 422, endPage: 441, pageCount: 20 },
  { juz: 23, startPage: 442, endPage: 461, pageCount: 20 },
  { juz: 24, startPage: 462, endPage: 481, pageCount: 20 },
  { juz: 25, startPage: 482, endPage: 501, pageCount: 20 },
  { juz: 26, startPage: 502, endPage: 521, pageCount: 20 },
  { juz: 27, startPage: 522, endPage: 541, pageCount: 20 },
  { juz: 28, startPage: 542, endPage: 561, pageCount: 20 },
  { juz: 29, startPage: 562, endPage: 581, pageCount: 20 },
  { juz: 30, startPage: 582, endPage: 604, pageCount: 23 },
];

export function pagesForJuz(juzNumber: number): number[] {
  const range = JUZ_PAGE_RANGES[juzNumber - 1];
  if (!range) return [];
  const list: number[] = [];
  for (let p = range.startPage; p <= range.endPage; p++) list.push(p);
  return list;
}

export function juzForPage(pageNumber: number): number {
  const found = JUZ_PAGE_RANGES.find((r) => pageNumber >= r.startPage && pageNumber <= r.endPage);
  return found?.juz ?? 1;
}

/**
 * Pages whose font file was on disk when first asked: one directory listing instead of one file
 * check per page, so the Offline Mushaf sheet (604 pages, 30 Juz rows) opens without a stall.
 * Pages fetched since are 'loaded' in `statuses`; clearing the cache or a damaged file resets it.
 */
let pagesOnDisk: Set<number> | null = null;

function readPagesOnDisk(fs: FsModule): Set<number> | null {
  const dir = new fs.Directory(fs.Paths.cache, 'qcf-v2');
  if (!dir.exists) return new Set();
  if (typeof dir.list !== 'function') return null;
  const pages = new Set<number>();
  for (const entry of dir.list()) {
    const match = /^p(\d+)\.ttf$/.exec(entry.name ?? '');
    if (match && (entry.size ?? 0) > 1024) pages.add(Number(match[1]));
  }
  return pages;
}

export function isQcfPageCached(pageNumber: number): boolean {
  if (getQcfFontStatus(pageNumber) === 'loaded') return true;
  if (Platform.OS === 'web') return false;
  const fs = loadFsModule();
  if (!fs) return false;
  try {
    pagesOnDisk ??= readPagesOnDisk(fs);
    if (pagesOnDisk) return pagesOnDisk.has(pageNumber);
    // No directory listing on this platform: look at the one file.
    const dir = new fs.Directory(fs.Paths.cache, 'qcf-v2');
    if (!dir.exists) return false;
    const target = new fs.File(dir, `p${pageNumber}.ttf`);
    return target.exists && (target.size ?? 0) > 1024;
  } catch {
    return false;
  }
}

export function isQcfJuzCached(juzNumber: number): boolean {
  const pages = pagesForJuz(juzNumber);
  if (!pages.length) return false;
  return pages.every((p) => isQcfPageCached(p));
}

export interface OfflineMushafStats {
  downloadedCount: number;
  totalPages: number;
  percent: number;
  isComplete: boolean;
  totalSizeMb: number;
}

export function getOfflineMushafStats(): OfflineMushafStats {
  if (!statsDirty && cachedStats !== null) {
    return cachedStats;
  }
  let downloadedCount = 0;
  for (let p = QCF_PAGE_MIN; p <= QCF_PAGE_MAX; p++) {
    if (isQcfPageCached(p)) downloadedCount++;
  }
  if (cachedStats !== null && cachedStats.downloadedCount === downloadedCount) {
    statsDirty = false;
    return cachedStats;
  }
  const totalPages = QCF_PAGE_MAX;
  const percent = Math.round((downloadedCount / totalPages) * 100);
  const totalSizeMb = Math.round((downloadedCount * 75) / 1024 * 10) / 10;
  cachedStats = {
    downloadedCount,
    totalPages,
    percent,
    isComplete: downloadedCount === totalPages,
    totalSizeMb,
  };
  statsDirty = false;
  return cachedStats;
}

let activeBatchAbort: (() => void) | null = null;
const batchListeners = new Set<() => void>();

export function subscribeBatchProgress(listener: () => void): () => void {
  batchListeners.add(listener);
  return () => { batchListeners.delete(listener); };
}

function emitBatchProgress() {
  invalidateOfflineStats();
  batchListeners.forEach((fn) => fn());
}

/** What a download run fetches: the whole Mushaf, one juz (its number), or some pages. */
export type BatchTask = 'all' | number | null;

export interface BatchDownloadState {
  isDownloading: boolean;
  total: number;
  completed: number;
  task: BatchTask;
  error: string | null;
}

let batchState: BatchDownloadState = {
  isDownloading: false,
  total: 0,
  completed: 0,
  task: null,
  error: null,
};

export function getBatchDownloadState(): BatchDownloadState {
  return batchState;
}

export function cancelBatchDownload(): void {
  activeBatchAbort?.();
  activeBatchAbort = null;
  batchState = { ...batchState, isDownloading: false, task: null };
  emitBatchProgress();
}

export async function downloadQcfPages(
  pages: number[],
  task: BatchTask = null,
): Promise<boolean> {
  if (batchState.isDownloading) return false;
  let aborted = false;
  activeBatchAbort = () => { aborted = true; };

  const missing = pages.filter((p) => !isQcfPageCached(p));
  if (missing.length === 0) {
    emitBatchProgress();
    return true;
  }

  batchState = {
    isDownloading: true,
    total: missing.length,
    completed: 0,
    task,
    error: null,
  };
  emitBatchProgress();

  const CONCURRENCY = 4;
  let cursor = 0;
  let successCount = 0;

  async function worker() {
    while (cursor < missing.length && !aborted) {
      const idx = cursor++;
      const page = missing[idx]!;
      try {
        const ok = await ensureQcfFont(page);
        if (ok) successCount++;
      } catch {
        // Continue next page
      }
      batchState = {
        ...batchState,
        completed: Math.min(cursor, missing.length),
      };
      emitBatchProgress();
    }
  }

  const workers = Array.from({ length: Math.min(CONCURRENCY, missing.length) }, () => worker());
  await Promise.all(workers);

  const done = !aborted;
  batchState = {
    isDownloading: false,
    total: missing.length,
    completed: successCount,
    task: null,
    error: aborted ? 'Cancelled' : null,
  };
  activeBatchAbort = null;
  emitBatchProgress();
  return done;
}

export async function downloadAllMushafFonts(): Promise<boolean> {
  const allPages = Array.from({ length: QCF_PAGE_MAX }, (_, i) => i + 1);
  return downloadQcfPages(allPages, 'all');
}

export async function downloadJuzFonts(juzNumber: number): Promise<boolean> {
  const pages = pagesForJuz(juzNumber);
  return downloadQcfPages(pages, juzNumber);
}

export async function clearQcfFontCache(): Promise<void> {
  cancelBatchDownload();
  const fs = loadFsModule();
  if (fs) {
    try {
      const dir = new fs.Directory(fs.Paths.cache, 'qcf-v2');
      if (dir.exists && typeof dir.delete === 'function') {
        dir.delete();
      }
    } catch {
      // Ignore
    }
  }
  statuses.clear();
  inFlight.clear();
  pagesOnDisk = null;
  invalidateOfflineStats();
  emitBatchProgress();
}

/** React hook for managing and observing offline Mushaf font pack downloads. */
export function useOfflineMushaf() {
  const state = useSyncExternalStore(
    subscribeBatchProgress,
    getBatchDownloadState,
    getBatchDownloadState,
  );
  const stats = useSyncExternalStore(
    subscribeBatchProgress,
    getOfflineMushafStats,
    getOfflineMushafStats,
  );
  return {
    ...state,
    stats,
    downloadAll: downloadAllMushafFonts,
    downloadJuz: downloadJuzFonts,
    cancel: cancelBatchDownload,
    clearCache: clearQcfFontCache,
  };
}
