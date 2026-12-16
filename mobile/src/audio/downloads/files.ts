import { refKey, type Manifest } from './manifest';

/** Where downloaded recitations live: the documents folder, which iOS never clears for space. */
const ROOT = 'jariya-reciter-audio';
const MANIFEST = 'manifest.json';

/** The file operations downloads need, kept behind one seam so tests can stand in for the phone. */
export interface DownloadFiles {
  fileUri(key: string, name: string): string;
  /** Bytes of a complete file, 0 when it is not there. */
  size(key: string, name: string): number;
  /** Downloads to a ".part" file and only then names it, so a killed app never leaves a whole-looking file. */
  /** `onBytes` hears how far the file has come; `total` is 0 when the server doesn't say. */
  download(url: string, key: string, name: string, signal?: AbortSignal, onBytes?: (written: number, total: number) => void): Promise<number>;
  remove(key: string, name: string): void;
  removeFolder(key: string): void;
  readManifests(): Manifest[];
  /** Written beside the old one and then moved over it, so a killed app keeps the last good copy. */
  writeManifest(m: Manifest): Promise<void>;
  /** Drops the record of a reciter's surahs and keeps its folder. */
  removeManifest(key: string): void;
}

interface FsFile {
  exists: boolean;
  size: number | null;
  uri: string;
  delete(): void;
  move(to: FsFile, options?: { overwrite?: boolean }): Promise<void>;
  textSync(): string;
  write(content: string): Promise<void>;
  create(options?: { overwrite?: boolean }): void;
}
interface FsDirectory {
  exists: boolean;
  create(options?: { intermediates?: boolean; idempotent?: boolean }): void;
  delete(): void;
  list(): (FsDirectory | FsFile)[];
  name: string;
}
interface FsModule {
  File: { new (...parts: unknown[]): FsFile; downloadFileAsync(
    url: string,
    to: FsFile,
    o?: { idempotent?: boolean; signal?: AbortSignal; onProgress?: (p: { bytesWritten: number; totalBytes: number }) => void },
  ): Promise<FsFile>;
  };
  Directory: new (...parts: unknown[]) => FsDirectory;
  Paths: { document: unknown };
}

let override: DownloadFiles | null | undefined;
let native: DownloadFiles | null | undefined;

/** Tests put a fake in place; null means "no file system" (web). */
export function setDownloadFiles(files: DownloadFiles | null | undefined): void {
  override = files;
}

export function downloadFiles(): DownloadFiles | null {
  if (override !== undefined) return override;
  if (native === undefined) native = nativeFiles();
  return native;
}

function nativeFiles(): DownloadFiles | null {
  let fs: FsModule;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const m = require('expo-file-system') as Partial<FsModule>;
    if (!m.File || !m.Directory || !m.Paths?.document) return null;
    fs = m as FsModule;
  } catch {
    return null;
  }
  const root = () => new fs.Directory(fs.Paths.document, ROOT);
  const folder = (key: string) => {
    const dir = new fs.Directory(fs.Paths.document, ROOT, key);
    if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
    return dir;
  };
  const place = (key: string) => new fs.Directory(fs.Paths.document, ROOT, key);
  /** Reading never creates a folder; only writing does. */
  const file = (key: string, name: string) => new fs.File(place(key), name);
  const fileToWrite = (key: string, name: string) => new fs.File(folder(key), name);
  /** A manifest, or null when the file is missing or cut off (an unreadable one counts as nothing downloaded). */
  const readJson = (f: FsFile): Manifest | null => {
    try {
      return f.exists ? (JSON.parse(f.textSync()) as Manifest) : null;
    } catch {
      return null;
    }
  };
  const forget = (f: FsFile) => {
    try {
      if (f.exists) f.delete();
    } catch {
      // A file that will not go is overwritten next time.
    }
  };

  return {
    fileUri: (key, name) => file(key, name).uri,
    size: (key, name) => {
      const f = file(key, name);
      return f.exists ? (f.size ?? 0) : 0;
    },
    download: async (url, key, name, signal, onBytes) => {
      const part = fileToWrite(key, `${name}.part`);
      forget(part);
      try {
        const onProgress = onBytes ? (p: { bytesWritten: number; totalBytes: number }) => onBytes(p.bytesWritten, Math.max(0, p.totalBytes)) : undefined;
        const got = await fs.File.downloadFileAsync(url, part, { idempotent: true, signal, onProgress });
        if (!got.exists || (got.size ?? 0) <= 0) throw new Error('Download was empty');
        const done = file(key, name);
        forget(done);
        await got.move(done);
        return done.size ?? got.size ?? 0;
      } catch (e) {
        forget(part);
        throw e;
      }
    },
    remove: (key, name) => forget(file(key, name)),
    removeFolder: (key) => {
      const dir = new fs.Directory(fs.Paths.document, ROOT, key);
      try {
        if (dir.exists) dir.delete();
      } catch {
        // Left for the next removal.
      }
    },
    readManifests: () => {
      const dir = root();
      if (!dir.exists) return [];
      const out: Manifest[] = [];
      for (const entry of dir.list()) {
        if (!(entry instanceof fs.Directory)) continue;
        // iOS replaces a file by deleting it and then moving the new one in; an app killed in
        // between leaves only the new copy, complete, under its ".part" name.
        const m = readJson(new fs.File(entry, MANIFEST)) ?? readJson(new fs.File(entry, `${MANIFEST}.part`));
        if (m) out.push(m);
      }
      return out;
    },
    writeManifest: async (m) => {
      const key = refKey(m.ref);
      const next = fileToWrite(key, `${MANIFEST}.part`);
      forget(next);
      next.create({ overwrite: true });
      await next.write(JSON.stringify(m));
      await next.move(file(key, MANIFEST), { overwrite: true });
    },
    removeManifest: (key) => {
      forget(file(key, MANIFEST));
      forget(file(key, `${MANIFEST}.part`));
    },
  };
}
