import type { AyahAudio, ReciterId, ReciterKind, ReciterSource } from '../../api/types';

/** One recording a Learner can download: the same three fields the reader settings pick a reciter by. */
export type DownloadRef = { source: ReciterSource; id: ReciterId; kind: ReciterKind };

/** A surah that is wholly on the phone: its ayah list (with word timings) and the files it plays. */
export type SurahDownload = {
  chapter: number;
  list: AyahAudio[];
  /** File URLs, each once; a whole-surah recording has one. */
  files: string[];
  bytes: number;
  /** When the ayah list was last fetched from the server. */
  syncedAt: number;
};

export type Manifest = { ref: DownloadRef; surahs: Record<number, SurahDownload> };

const DAY_MS = 24 * 60 * 60 * 1000;
/** Quran content is kept at most 7 days (CLAUDE.md, ADR 0007): an older list is not used. */
export const FRESH_MS = 7 * DAY_MS;
/** Lists are fetched again after 3 days whenever the phone is online, so the window keeps rolling. */
export const REFRESH_AFTER_MS = 3 * DAY_MS;

/** A folder-safe name for a recording, e.g. "qf-7-ayah". */
export function refKey(ref: DownloadRef): string {
  return `${ref.source}-${String(ref.id).replace(/[^A-Za-z0-9_-]/g, '_')}-${ref.kind}`;
}

export const sameRef = (a: DownloadRef, b: DownloadRef): boolean => refKey(a) === refKey(b);

export const isFresh = (s: SurahDownload, now: number): boolean => now - s.syncedAt <= FRESH_MS;
export const needsRefresh = (s: SurahDownload, now: number): boolean => now - s.syncedAt > REFRESH_AFTER_MS;

/** The distinct file URLs a list plays, in list order. */
export function filesOf(list: AyahAudio[]): string[] {
  return [...new Set(list.map((a) => a.url))];
}

/** Quran.com ayah reciters keep their basmala as the first file of Al-Fatihah, so it comes too. */
export const needsFatihah = (ref: DownloadRef): boolean => ref.source === 'qf' && ref.kind === 'ayah';

export function totals(m: Manifest | undefined): { surahs: number; bytes: number } {
  const all = Object.values(m?.surahs ?? {});
  return { surahs: all.length, bytes: all.reduce((sum, s) => sum + s.bytes, 0) };
}
