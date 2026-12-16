import type { DownloadFiles } from '../audio/downloads/files';
import { refKey, type Manifest } from '../audio/downloads/manifest';

/** An in-memory phone for download tests: file sizes by "<folder>/<name>", and manifests by folder. */
export function fakeFiles() {
  const disk = new Map<string, number>();
  const manifests = new Map<string, Manifest>();
  const removedFolders: string[] = [];
  const files: DownloadFiles = {
    fileUri: (key, name) => `file:///docs/${key}/${name}`,
    size: (key, name) => disk.get(`${key}/${name}`) ?? 0,
    download: async (_url, key, name) => {
      disk.set(`${key}/${name}`, 10);
      return 10;
    },
    remove: (key, name) => void disk.delete(`${key}/${name}`),
    removeFolder: (key) => {
      removedFolders.push(key);
      manifests.delete(key);
      for (const k of [...disk.keys()]) if (k.startsWith(`${key}/`)) disk.delete(k);
    },
    readManifests: () => [...manifests.values()],
    writeManifest: async (m) => void manifests.set(refKey(m.ref), m),
    removeManifest: (key) => void manifests.delete(key),
  };
  return { files, disk, manifests, removedFolders };
}
