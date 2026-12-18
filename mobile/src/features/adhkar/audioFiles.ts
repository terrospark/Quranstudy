/**
 * The recordings already played, kept on the phone (one `<id>.mp3` each, in the documents folder
 * so the system does not clear them) so a dhikr heard once plays offline after that. All of them
 * together are about 100 MB; nothing is fetched before it is played.
 */
const FOLDER = 'jariya-adhkar-audio';
const pending = new Map<number, Promise<string>>();

interface SavedFile {
  exists: boolean;
  size?: number | null;
  uri: string;
  delete?: () => void;
}

interface FileSystemModule {
  File: {
    new (...parts: unknown[]): SavedFile;
    downloadFileAsync(url: string, destination: SavedFile, options?: { idempotent?: boolean }): Promise<SavedFile>;
  };
  Directory: {
    new (...parts: unknown[]): { exists: boolean; create(options?: { intermediates?: boolean; idempotent?: boolean }): void };
  };
  Paths: { document: unknown };
}

function loadFileSystem(): FileSystemModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const module = require('expo-file-system') as Partial<FileSystemModule>;
    if (module.File && module.Directory && module.Paths?.document) return module as FileSystemModule;
  } catch {
    // Web and tests: no native files, the browser's own cache serves.
  }
  return null;
}

const isHttps = (url: string) => {
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
};

function fileFor(fs: FileSystemModule, id: number): SavedFile {
  const folder = new fs.Directory(fs.Paths.document, FOLDER);
  if (!folder.exists) folder.create({ intermediates: true, idempotent: true });
  return new fs.File(folder, `${id}.mp3`);
}

const complete = (f: SavedFile) => f.exists && (f.size ?? 0) > 0;

/** The saved copy of a dhikr's recording if it is whole, else null. Never waits, never downloads. */
export function savedDhikrAudio(id: number): string | null {
  if (pending.has(id)) return null;
  const fs = loadFileSystem();
  if (!fs) return null;
  try {
    const file = fileFor(fs, id);
    return complete(file) ? file.uri : null;
  } catch {
    return null;
  }
}

/**
 * The recording of a dhikr as a file on the phone, downloading it the first time. Where there is
 * no file system (web) the address itself comes back, to be streamed.
 */
export function saveDhikrAudio(id: number, url: string): Promise<string> {
  if (!isHttps(url)) return Promise.reject(new Error('Adhkar audio must be https'));
  const fs = loadFileSystem();
  if (!fs) return Promise.resolve(url);
  const existing = pending.get(id);
  if (existing) return existing;
  let file: SavedFile;
  try {
    file = fileFor(fs, id);
  } catch (e) {
    return Promise.reject(e instanceof Error ? e : new Error('No folder for adhkar audio'));
  }
  if (complete(file)) return Promise.resolve(file.uri);
  const download = fs.File.downloadFileAsync(url, file, { idempotent: true })
    .then((saved) => {
      if (!complete(saved)) throw new Error('Adhkar audio download was incomplete');
      return saved.uri;
    })
    .catch((error: unknown) => {
      try {
        file.delete?.();
      } catch {
        // A partial file is replaced on the next try.
      }
      throw error;
    })
    .finally(() => pending.delete(id));
  pending.set(id, download);
  return download;
}
