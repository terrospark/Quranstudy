import { Platform } from 'react-native';

/**
 * The Quran text saved on the phone: one file per printed page and translation, holding exactly
 * what the API sent for it. The files are the only record of what is saved, so a download cut off
 * half way simply leaves some pages missing.
 *
 * They live in the cache folder: iOS keeps them out of iCloud backups and may clear them when the
 * phone is full, and a cleared page is fetched again.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
/**
 * A saved page is not used after six days. Quran content may be kept for at most seven, and the
 * server's copy can already be a day old when it reaches the phone.
 */
export const PAGE_MAX_AGE_MS = 6 * DAY_MS;
/** From this age a page is fetched again, leaving two days to find a connection. */
export const PAGE_REFRESH_MS = 4 * DAY_MS;

interface FsFile {
  exists: boolean;
  uri: string;
  name?: string;
  modificationTime?: number | null;
  text(): Promise<string>;
  write(content: string): Promise<void> | void;
  move(to: FsFile, options?: { overwrite?: boolean }): Promise<void> | void;
  delete(): void;
}
interface FsDirectory {
  exists: boolean;
  create(options?: { intermediates?: boolean; idempotent?: boolean }): void;
  list(): (FsFile & { name: string })[];
}
interface FsModule {
  File: new (...parts: unknown[]) => FsFile;
  Directory: new (...parts: unknown[]) => FsDirectory;
  Paths: { cache: unknown };
}

function fileSystem(): FsModule | null {
  if (Platform.OS === 'web') return null;
  try {
    // Lazy, so test suites that do not touch files need no mock for it.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const m = require('expo-file-system') as Partial<FsModule>;
    return m?.File && m.Directory && m.Paths?.cache ? (m as FsModule) : null;
  } catch {
    return null;
  }
}

/** Whether this platform can keep pages at all (a browser cannot). */
export const canSavePages = (): boolean => fileSystem() !== null;

const folder = (fs: FsModule) => new fs.Directory(fs.Paths.cache, 'qcf-v2', 'pages');

/** Madani pages keep the plain name; other prints add `_m{mushaf}`. */
const fileName = (page: number, translationId: number, mushaf: number | null) =>
  `p${page}_t${translationId}${mushaf === null ? '' : `_m${mushaf}`}.json`;

/** The platform gives seconds or milliseconds; 0 when it cannot say, which counts as too old. */
function modifiedAt(file: { modificationTime?: number | null }): number {
  const t = file.modificationTime ?? 0;
  return t > 0 && t < 1e12 ? t * 1000 : t;
}

/** A clock put right by a little is no reason to fetch everything again. */
const CLOCK_SLACK_MS = 60 * 60 * 1000;

/** A date in the future says nothing about age: the phone's clock was wrong then, or is now. */
const isFresh = (savedAt: number, maxAge: number, now: number) =>
  savedAt > 0 && savedAt <= now + CLOCK_SLACK_MS && now - savedAt < maxAge;

/** When each file was saved, from one listing of the folder and kept up as pages are written. */
let index: Map<string, number> | null = null;
/** Each write has its own part file: the reader and the download may save the same page at once. */
let writes = 0;

function savedAt(fs: FsModule): Map<string, number> {
  if (index) return index;
  const found = new Map<string, number>();
  const dir = folder(fs);
  if (dir.exists) {
    for (const entry of dir.list()) {
      const at = modifiedAt(entry);
      if (entry.name.endsWith('.json') && isFresh(at, PAGE_MAX_AGE_MS, Date.now())) found.set(entry.name, at);
      // Too old to show, so not kept either; or left by an app closed in the middle of a write.
      else removeQuietly(entry);
    }
  }
  index = found;
  return found;
}

function removeQuietly(file: FsFile): void {
  try {
    file.delete();
  } catch {
    // Already gone.
  }
}

/** Forgets the listing, so the next look at the folder sees what the system or a clear has removed. */
export function forgetPageIndex(): void {
  index = null;
}

/** Saves a page beside its old copy and then moves it over, so a killed app never leaves half a page. */
export async function writePage(page: number, translationId: number, verses: unknown[], mushaf: number | null = null): Promise<boolean> {
  const fs = fileSystem();
  if (!fs || verses.length === 0) return false;
  try {
    const dir = folder(fs);
    if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
    const name = fileName(page, translationId, mushaf);
    const part = new fs.File(dir, `${name}.${writes++}.part`);
    try {
      await part.write(JSON.stringify(verses));
      await part.move(new fs.File(dir, name), { overwrite: true });
    } catch (error) {
      removeQuietly(part);
      throw error;
    }
    savedAt(fs).set(name, Date.now());
    return true;
  } catch {
    // The phone may be full. The page is still on screen; it is only not kept.
    return false;
  }
}

/** A saved page's ayat, or null when it is missing, over six days old or unreadable. */
export async function readPage<T>(page: number, translationId: number, mushaf: number | null = null): Promise<T[] | null> {
  const fs = fileSystem();
  if (!fs) return null;
  try {
    const file = new fs.File(folder(fs), fileName(page, translationId, mushaf));
    if (!file.exists || !isFresh(modifiedAt(file), PAGE_MAX_AGE_MS, Date.now())) return null;
    const verses = parsed(await file.text());
    if (Array.isArray(verses) && verses.length > 0) return verses as T[];
    // Damaged: out of the way, so it is fetched again.
    removeQuietly(file);
    index?.delete(file.name ?? fileName(page, translationId, mushaf));
    return null;
  } catch {
    return null;
  }
}

/** The same page saved with whichever translation is here: for drawing its Arabic when its own copy cannot be fetched. */
export async function readPageInAnyTranslation<T>(page: number, mushaf: number | null = null): Promise<T[] | null> {
  const fs = fileSystem();
  if (!fs) return null;
  try {
    for (const name of savedAt(fs).keys()) {
      const match = /^p(\d+)_t(\d+)(?:_m(\d+))?\.json$/.exec(name);
      if (!match || Number(match[1]) !== page || (match[3] ? Number(match[3]) : null) !== mushaf) continue;
      const verses = await readPage<T>(page, Number(match[2]), mushaf);
      if (verses) return verses;
    }
  } catch {
    // Nothing usable is saved.
  }
  return null;
}

function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Which of these Madani pages are not saved, or are older than `maxAge`. */
export function pagesOlderThan(maxAge: number, pages: readonly number[], translationId: number, now = Date.now()): number[] {
  const fs = fileSystem();
  if (!fs) return [...pages];
  try {
    const known = savedAt(fs);
    return pages.filter((p) => !isFresh(known.get(fileName(p, translationId, null)) ?? 0, maxAge, now));
  } catch {
    return [...pages];
  }
}

/** Removes the Madani pages saved with any other translation. */
export function removeOtherTranslations(translationId: number): void {
  const fs = fileSystem();
  if (!fs) return;
  const known = savedAt(fs);
  for (const name of [...known.keys()]) {
    const match = /^p\d+_t(\d+)\.json$/.exec(name);
    if (!match || Number(match[1]) === translationId) continue;
    removeQuietly(new fs.File(folder(fs), name));
    known.delete(name);
  }
}
