import { fileNameForUrl } from './fileName';

/**
 * The recordings about to be played, saved on the phone ahead of their turn so one ayah follows
 * another without waiting on the network. A small cache, not a download the Learner asked for: the
 * newest KEEP files, none older than 7 days (the limit for Quran content), in the system's cache
 * folder. One file is fetched at a time, so they never crowd out the ayah that is streaming.
 */
const FOLDER = 'jariya-ahead-audio';
const KEEP = 60;
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
/** How many files may wait for their turn to be fetched; past that the oldest request is dropped. */
const MAX_QUEUED = 3;

interface SavedFile {
  exists: boolean;
  size?: number | null;
  uri: string;
  lastModified?: number | null;
  delete?: () => void;
}

interface FileSystemModule {
  File: {
    new (...parts: unknown[]): SavedFile;
    downloadFileAsync(
      url: string,
      destination: SavedFile,
      options?: { idempotent?: boolean; signal?: AbortSignal },
    ): Promise<SavedFile>;
  };
  Directory: {
    new (...parts: unknown[]): {
      exists: boolean;
      create(options?: { intermediates?: boolean; idempotent?: boolean }): void;
      list(): SavedFile[];
    };
  };
  Paths: { cache: unknown };
}

const queue: string[] = [];
let running: { url: string; abort: AbortController; done: Promise<void> } | null = null;
/** The saved file a player was last given: never cleared away while it may still be playing. */
let inHand: string | null = null;

function fileSystem(): FileSystemModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Platform } = require('react-native') as typeof import('react-native');
    if (Platform.OS === 'web') return null;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const module = require('expo-file-system') as Partial<FileSystemModule>;
    if (module.File && module.Directory && module.Paths?.cache) return module as FileSystemModule;
  } catch {
    // Web and tests: no native files.
  }
  return null;
}

function folder(fs: FileSystemModule) {
  const dir = new fs.Directory(fs.Paths.cache, FOLDER);
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

const fileFor = (fs: FileSystemModule, url: string): SavedFile => new fs.File(folder(fs), fileNameForUrl(url));

/** Under 7 days old. A file with no date, or one from a clock since set back, does not count. */
function fresh(file: SavedFile): boolean {
  return typeof file.lastModified === 'number' && Math.abs(Date.now() - file.lastModified) < MAX_AGE_MS;
}

function remove(file: SavedFile): void {
  try {
    if (file.exists) file.delete?.();
  } catch {
    // The system may have cleared it already.
  }
}

/** Clears files past 7 days, and all but the newest KEEP. */
export function pruneAhead(): void {
  const fs = fileSystem();
  if (!fs) return;
  try {
    const files = folder(fs)
      .list()
      .filter((f) => f.uri !== inHand && !(running && f.uri.endsWith(fileNameForUrl(running.url))))
      .sort((a, b) => (b.lastModified ?? 0) - (a.lastModified ?? 0));
    files.forEach((f, i) => {
      if (i >= KEEP || !fresh(f)) remove(f);
    });
  } catch {
    // Tidying is tried again after the next save.
  }
}

/** The saved copy of a recording if it is whole and under 7 days old, else null. */
export function savedAhead(url: string): string | null {
  if (running?.url === url) return null;
  const fs = fileSystem();
  if (!fs) return null;
  try {
    const file = fileFor(fs, url);
    if (!file.exists || (file.size ?? 0) <= 0) return null;
    if (!fresh(file)) {
      remove(file);
      return null;
    }
    inHand = file.uri;
    return file.uri;
  } catch {
    return null;
  }
}

function next(fs: FileSystemModule): void {
  if (running) return;
  const url = queue.shift();
  if (url === undefined) return;
  let file: SavedFile;
  try {
    file = fileFor(fs, url);
  } catch {
    // No room for a folder: everything streams.
    queue.length = 0;
    return;
  }
  const abort = new AbortController();
  const job = { url, abort, done: Promise.resolve() };
  running = job;
  job.done = fs.File.downloadFileAsync(url, file, { idempotent: true, signal: abort.signal })
    .then((saved) => {
      if (abort.signal.aborted || !saved.exists || (saved.size ?? 0) <= 0) remove(file);
    })
    // A failed head start costs nothing: the ayah streams when its turn comes.
    .catch(() => remove(file))
    .then(() => {
      running = null;
      pruneAhead();
      next(fs);
    });
}

/** Saves a recording for its turn. False where files cannot be kept (the web, tests). */
export function saveAhead(url: string): boolean {
  if (!url.startsWith('https://')) return false;
  const fs = fileSystem();
  if (!fs) return false;
  if (running?.url === url || queue.includes(url)) return true;
  try {
    const file = fileFor(fs, url);
    if (file.exists && (file.size ?? 0) > 0 && fresh(file)) return true;
  } catch {
    return false;
  }
  queue.push(url);
  while (queue.length > MAX_QUEUED) queue.shift();
  next(fs);
  return true;
}

/** Whether this recording is being fetched, or waiting to be. */
export function isSavingAhead(url: string): boolean {
  return running?.url === url || queue.includes(url);
}

/**
 * The recording's turn came before it was saved. One on its way gets `waitMs` to arrive, since it
 * has a head start on a new stream; otherwise it is called off (null), so that the same audio is
 * not fetched twice over at the moment the connection matters most.
 */
export async function finishAhead(url: string, waitMs: number): Promise<string | null> {
  const queued = queue.indexOf(url);
  if (queued >= 0) queue.splice(queued, 1);
  const job = running;
  if (job?.url !== url) return savedAhead(url);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<'late'>((resolve) => {
    timer = setTimeout(() => resolve('late'), waitMs);
  });
  const outcome = await Promise.race([job.done, late]);
  clearTimeout(timer);
  if (outcome === 'late') {
    job.abort.abort();
    return null;
  }
  return savedAhead(url);
}

/** Forgets a saved copy the player could not play, so the next try streams it. */
export function dropAhead(url: string): void {
  const fs = fileSystem();
  if (!fs) return;
  try {
    remove(fileFor(fs, url));
  } catch {
    // Nothing saved.
  }
}
