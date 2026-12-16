import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { AyahAudio } from '../../api/types';
import { fileNameForUrl } from '../fileName';
import { downloadFiles } from './files';
import { isFresh, needsFatihah, refKey, sameRef, type DownloadRef, type Manifest, type SurahDownload } from './manifest';

/** One surah waiting to come down. */
export type Job = { ref: DownloadRef; chapter: number };
/**
 * The surah coming down now. `fraction` counts part-done files too, so a single 268 MB whole-surah
 * file moves; `bytesTotal` is 0 until every file still to come has told us its size.
 */
export type Active = { key: string; chapter: number; done: number; total: number; fraction: number; bytes: number; bytesTotal: number };
export type Waiting = 'wifi' | 'offline' | null;

interface Store {
  /** By `refKey`: every surah that is wholly on the phone. */
  manifests: Record<string, Manifest>;
  pending: Job[];
  active: Active | null;
  waiting: Waiting;
  /** By `refKey`: chapters whose last attempt did not finish. */
  failed: Record<string, number[]>;
  allowCellular: boolean;

  loadManifests: () => void;
  setAllowCellular: (v: boolean) => void;
  /** Records a surah whose files are all on the phone. */
  saveSurah: (ref: DownloadRef, surah: SurahDownload) => Promise<void>;
  removeSurah: (ref: DownloadRef, chapter: number) => Promise<void>;
  removeReciter: (ref: DownloadRef) => Promise<void>;

  savedList: (ref: DownloadRef, chapter: number, now?: number) => AyahAudio[] | null;
  localAudio: (url: string, now?: number) => string | null;
}

type Where = { key: string; name: string; chapter: number };

/** URL → where it lives, rebuilt only when the manifests object changes. */
let indexed: { from: Record<string, Manifest>; map: Map<string, Where[]> } | null = null;
function indexOf(manifests: Record<string, Manifest>): Map<string, Where[]> {
  if (indexed?.from === manifests) return indexed.map;
  const map = new Map<string, Where[]>();
  for (const [key, m] of Object.entries(manifests)) {
    for (const s of Object.values(m.surahs)) {
      for (const url of s.files) {
        const at = map.get(url) ?? [];
        at.push({ key, name: fileNameForUrl(url), chapter: s.chapter });
        map.set(url, at);
      }
    }
  }
  indexed = { from: manifests, map };
  return map;
}

/** Whether a file is on the phone for a downloaded surah, whatever the age of that surah's list. */
export function isDownloadedFile(url: string | undefined): boolean {
  return !!url && (indexOf(useDownloads.getState().manifests).get(url)?.length ?? 0) > 0;
}

/** Manifest changes for one reciter run one after another, each built from the latest state. */
const lanes = new Map<string, Promise<unknown>>();
function inTurn<T>(key: string, change: () => Promise<T>): Promise<T> {
  const run = (lanes.get(key) ?? Promise.resolve()).then(change, change);
  const settled = run.catch(() => undefined);
  lanes.set(key, settled);
  void settled.then(() => {
    if (lanes.get(key) === settled) lanes.delete(key);
  });
  return run;
}

const withoutKey = <T>(record: Record<string, T>, key: string): Record<string, T> => {
  const { [key]: _gone, ...rest } = record;
  return rest;
};

export const useDownloads = create<Store>()(
  persist(
    (set, get) => ({
      manifests: {},
      pending: [],
      active: null,
      waiting: null,
      failed: {},
      allowCellular: false,

      loadManifests: () => {
        const files = downloadFiles();
        if (!files) return;
        const manifests: Record<string, Manifest> = {};
        for (const m of files.readManifests()) {
          if (m?.ref && m.surahs) manifests[refKey(m.ref)] = m;
        }
        set({ manifests });
      },

      setAllowCellular: (allowCellular) => set({ allowCellular }),

      saveSurah: (ref, surah) => {
        const key = refKey(ref);
        return inTurn(key, async () => {
          const files = downloadFiles();
          if (!files) return;
          const had = get().manifests[key];
          const next: Manifest = { ref, surahs: { ...(had?.surahs ?? {}), [surah.chapter]: surah } };
          await files.writeManifest(next);
          set((s) => ({ manifests: { ...s.manifests, [key]: next } }));
        });
      },

      removeSurah: (ref, chapter) => {
        const key = refKey(ref);
        set((s) => ({ pending: s.pending.filter((j) => !(sameRef(j.ref, ref) && j.chapter === chapter)) }));
        return inTurn(key, async () => {
          const files = downloadFiles();
          const had = get().manifests[key];
          const gone = had?.surahs[chapter];
          if (!files || !had || !gone) return;
          const { [chapter]: _removed, ...rest } = had.surahs;
          // Ayah reciters open every surah with Al-Fatihah's first file, the basmala.
          if (chapter === 1 && needsFatihah(ref) && Object.keys(rest).length > 0) return;

          const stillUsed = new Set(Object.values(rest).flatMap((s) => s.files));
          const { pending, active } = get();
          const stillComing = active?.key === key || pending.some((j) => sameRef(j.ref, ref));
          if (Object.keys(rest).length === 0 && !stillComing) {
            files.removeFolder(key);
            set((s) => ({ manifests: withoutKey(s.manifests, key) }));
            return;
          }
          if (Object.keys(rest).length === 0) {
            // Another surah is still coming down into this folder: keep it, drop the record.
            files.removeManifest(key);
            set((s) => ({ manifests: withoutKey(s.manifests, key) }));
          } else {
            const next: Manifest = { ref, surahs: rest };
            await files.writeManifest(next);
            set((s) => ({ manifests: { ...s.manifests, [key]: next } }));
          }
          for (const url of gone.files) if (!stillUsed.has(url)) files.remove(key, fileNameForUrl(url));
        });
      },

      removeReciter: (ref) => {
        const key = refKey(ref);
        // The queue lets go at once; the files go after any save of this reciter already under way.
        set((s) => ({ failed: withoutKey(s.failed, key), pending: s.pending.filter((j) => !sameRef(j.ref, ref)) }));
        return inTurn(key, async () => {
          downloadFiles()?.removeFolder(key);
          set((s) => ({ manifests: withoutKey(s.manifests, key) }));
        });
      },

      savedList: (ref, chapter, now = Date.now()) => {
        const s = get().manifests[refKey(ref)]?.surahs[chapter];
        return s && s.list.length > 0 && isFresh(s, now) ? s.list : null;
      },

      localAudio: (url, now = Date.now()) => {
        const files = downloadFiles();
        if (!files) return null;
        const { manifests } = get();
        for (const at of indexOf(manifests).get(url) ?? []) {
          const s = manifests[at.key]?.surahs[at.chapter];
          if (!s || !isFresh(s, now)) continue;
          if (files.size(at.key, at.name) > 0) return files.fileUri(at.key, at.name);
        }
        return null;
      },
    }),
    {
      name: 'jariya-downloads',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ allowCellular: s.allowCellular, pending: s.pending }),
    },
  ),
);
