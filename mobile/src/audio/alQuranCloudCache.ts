const CACHE_DIRECTORY = 'jariya-alqurancloud-audio';
const pending = new Map<string, Promise<string>>();

interface CachedFile {
  exists: boolean;
  size?: number | null;
  uri: string;
  delete?: () => void;
}

interface FileSystemModule {
  File: {
    new (...parts: unknown[]): CachedFile;
    downloadFileAsync(
      url: string,
      destination: CachedFile,
      options?: { idempotent?: boolean },
    ): Promise<CachedFile>;
  };
  Directory: {
    new (...parts: unknown[]): {
      exists: boolean;
      create(options?: { intermediates?: boolean; idempotent?: boolean }): void;
    };
  };
  Paths: { cache: unknown };
}

function loadFileSystem(): FileSystemModule | null {
  try {
    // Keep native FileSystem out of suites that don't need local audio caching.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const module = require('expo-file-system') as Partial<FileSystemModule>;
    if (module.File && module.Directory && module.Paths?.cache) return module as FileSystemModule;
  } catch {
    // Web and test environments may not provide the native cache API.
  }
  return null;
}

function isApprovedAudioUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      url.hostname === 'cdn.islamic.network' &&
      url.pathname.startsWith('/quran/audio/')
    );
  } catch {
    return false;
  }
}

/** Stable, filesystem-safe filename derived from the provider URL. */
function fileNameForUrl(url: string): string {
  let first = 0x811c9dc5;
  let second = 0x9e3779b9;
  for (let i = 0; i < url.length; i += 1) {
    const char = url.charCodeAt(i);
    first = Math.imul(first ^ char, 0x01000193);
    second = Math.imul(second ^ char, 0x85ebca6b);
  }
  return `ayah-${(first >>> 0).toString(16)}${(second >>> 0).toString(16)}.mp3`;
}

/** The file an ayah is kept in, creating the cache folder on first use. */
function targetFor(fileSystem: FileSystemModule, url: string): CachedFile {
  const directory = new fileSystem.Directory(fileSystem.Paths.cache, CACHE_DIRECTORY);
  if (!directory.exists) directory.create({ intermediates: true, idempotent: true });
  return new fileSystem.File(directory, fileNameForUrl(url));
}

/**
 * The on-device copy of an AlQuranCloud ayah file if it is already complete, else null. Never
 * waits and never downloads, so playback can start from the network while the file is saved.
 * A file that is still downloading is not offered: it may be partial.
 */
export function cachedAlQuranCloudAudio(url: string): string | null {
  if (!isApprovedAudioUrl(url)) throw new Error('Invalid AlQuranCloud audio URL');
  if (pending.has(url)) return null;
  const fileSystem = loadFileSystem();
  if (!fileSystem) return null;
  try {
    const target = targetFor(fileSystem, url);
    return target.exists && (target.size ?? 0) > 0 ? target.uri : null;
  } catch {
    return null;
  }
}

/**
 * Downloads an AlQuranCloud ayah file on first playback and reuses it from the OS cache.
 * Downloads are lazy so selecting a reciter never downloads an entire surah.
 */
export async function cacheAlQuranCloudAudio(url: string): Promise<string> {
  if (!isApprovedAudioUrl(url)) throw new Error('Invalid AlQuranCloud audio URL');

  const fileSystem = loadFileSystem();
  // The browser/CDN HTTP cache is used where the native file API is unavailable.
  if (!fileSystem) return url;

  const existing = pending.get(url);
  if (existing) return existing;

  const target = targetFor(fileSystem, url);
  if (target.exists && (target.size ?? 0) > 0) return target.uri;

  const download = fileSystem.File.downloadFileAsync(url, target, { idempotent: true })
    .then((file) => {
      if (!file.exists || (file.size ?? 0) <= 0) {
        throw new Error('AlQuranCloud audio download was incomplete');
      }
      return file.uri;
    })
    .catch((error: unknown) => {
      try {
        target.delete?.();
      } catch {
        // A failed or partial cache file is safe to replace on the next attempt.
      }
      throw error;
    })
    .finally(() => {
      pending.delete(url);
    });

  pending.set(url, download);
  return download;
}
