import { downloadFiles, setDownloadFiles } from '../files';
import type { Manifest } from '../manifest';

// An in-memory expo-file-system: paths to text, folders as a set.
const mockDisk = new Map<string, string>();
const mockDirs = new Set<string>();
let mockFailWrites = false;
let mockKillInMove = false;

jest.mock('expo-file-system', () => {
  const join = (parts: unknown[]) =>
    parts.map((p) => (typeof p === 'string' ? p : (p as { uri: string }).uri)).join('/');
  class Directory {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(parts);
    }
    get exists() {
      return mockDirs.has(this.uri);
    }
    create() {
      // intermediates: every parent folder too
      const parts = this.uri.split('/');
      for (let i = 4; i <= parts.length; i++) mockDirs.add(parts.slice(0, i).join('/'));
    }
    delete() {
      mockDirs.delete(this.uri);
    }
    list() {
      return [...mockDirs].filter((d) => d.startsWith(`${this.uri}/`) && !d.slice(this.uri.length + 1).includes('/')).map((d) => new Directory(d));
    }
  }
  class File {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(parts);
    }
    get exists() {
      return mockDisk.has(this.uri);
    }
    get size() {
      return mockDisk.get(this.uri)?.length ?? 0;
    }
    create() {
      mockDisk.set(this.uri, '');
    }
    delete() {
      mockDisk.delete(this.uri);
    }
    textSync() {
      return mockDisk.get(this.uri) ?? '';
    }
    async write(text: string) {
      if (mockFailWrites) {
        // The app is killed halfway through the write.
        mockDisk.set(this.uri, text.slice(0, 5));
        throw new Error('killed');
      }
      mockDisk.set(this.uri, text);
    }
    async move(to: File, opts?: { overwrite?: boolean }) {
      if (mockDisk.has(to.uri) && !opts?.overwrite) throw new Error('exists');
      // iOS overwrites by deleting the old file first, then moving; the app can die in between.
      if (opts?.overwrite) mockDisk.delete(to.uri);
      if (mockKillInMove) throw new Error('killed');
      mockDisk.set(to.uri, mockDisk.get(this.uri) ?? '');
      mockDisk.delete(this.uri);
      this.uri = to.uri;
    }
  }
  return { File, Directory, Paths: { document: 'file:///docs' } };
});

const ref = { source: 'mp3quran' as const, id: 5, kind: 'chapter' as const };
const manifest = (chapters: number[]): Manifest => ({
  ref,
  surahs: Object.fromEntries(chapters.map((c) => [c, { chapter: c, list: [], files: [], bytes: 1, syncedAt: 1 }])),
});

beforeEach(() => {
  mockDisk.clear();
  mockDirs.clear();
  mockFailWrites = false;
  mockKillInMove = false;
  setDownloadFiles(undefined);
});

describe('download files', () => {
  it('keeps the last good manifest when a write is cut off', async () => {
    const files = downloadFiles()!;
    await files.writeManifest(manifest([1]));
    mockFailWrites = true;
    await expect(files.writeManifest(manifest([1, 2]))).rejects.toThrow('killed');
    expect(files.readManifests().map((m) => Object.keys(m.surahs))).toEqual([['1']]);
  });

  it('reads a manifest back after it is replaced', async () => {
    const files = downloadFiles()!;
    await files.writeManifest(manifest([1]));
    await files.writeManifest(manifest([1, 2]));
    expect(files.readManifests().map((m) => Object.keys(m.surahs))).toEqual([['1', '2']]);
  });

  it('keeps the new manifest when the app dies between removing the old one and moving the new one in', async () => {
    const files = downloadFiles()!;
    await files.writeManifest(manifest([1]));
    mockKillInMove = true;
    await expect(files.writeManifest(manifest([1, 2]))).rejects.toThrow('killed');
    expect(files.readManifests().map((m) => Object.keys(m.surahs))).toEqual([['1', '2']]);
  });

  it('forgets a removed record entirely, the half-moved copy too', async () => {
    const files = downloadFiles()!;
    await files.writeManifest(manifest([1]));
    mockKillInMove = true;
    await expect(files.writeManifest(manifest([1, 2]))).rejects.toThrow('killed');
    files.removeManifest('mp3quran-5-chapter');
    expect(files.readManifests()).toEqual([]);
  });
});

