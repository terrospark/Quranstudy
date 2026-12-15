import { isFresh, needsFatihah, refKey, sameRef, type DownloadRef, type Manifest } from '../../../audio/downloads/manifest';
import type { Active, Job, Waiting } from '../../../audio/downloads/store';
import { downloadText } from './downloadText';

/** The parts of the download store a row is drawn from. */
export type DownloadsView = {
  manifests: Record<string, Manifest>;
  pending: Job[];
  active: Active | null;
  waiting: Waiting;
  failed: Record<string, number[]>;
};

export type SurahRow =
  | { kind: 'idle' }
  /** bytesTotal is 0 until the size of everything still to come is known. */
  | { kind: 'downloading'; percent: number; bytes: number; bytesTotal: number }
  | { kind: 'waiting'; why: 'wifi' | 'offline' }
  | { kind: 'failed' }
  /** kept: Al-Fatihah held for the basmala of the reciter's other surahs, so it cannot be removed alone. */
  | { kind: 'saved'; bytes: number; kept: boolean }
  | { kind: 'stale' };

/** Al-Fatihah of a Quran.com ayah reciter stays while other surahs need its basmala. */
export function keptForBasmala(view: Pick<DownloadsView, 'manifests'>, ref: DownloadRef, chapter: number): boolean {
  if (chapter !== 1 || !needsFatihah(ref)) return false;
  return Object.keys(view.manifests[refKey(ref)]?.surahs ?? {}).some((c) => Number(c) !== 1);
}

/** What one surah's download row says for one recording. */
export function surahRow(view: DownloadsView, ref: DownloadRef, chapter: number, now = Date.now()): SurahRow {
  const key = refKey(ref);
  const saved = view.manifests[key]?.surahs[chapter];
  if (saved && isFresh(saved, now)) return { kind: 'saved', bytes: saved.bytes, kept: keptForBasmala(view, ref, chapter) };
  const active = view.active?.key === key && view.active.chapter === chapter ? view.active : null;
  if (active) return { kind: 'downloading', percent: Math.floor(active.fraction * 100), bytes: active.bytes, bytesTotal: active.bytesTotal };
  // An old list plays from the network until it is fetched again.
  if (saved) return { kind: 'stale' };
  if (view.failed[key]?.includes(chapter)) return { kind: 'failed' };
  if (view.pending.some((j) => j.chapter === chapter && sameRef(j.ref, ref))) {
    return view.waiting ? { kind: 'waiting', why: view.waiting } : { kind: 'downloading', percent: 0, bytes: 0, bytesTotal: 0 };
  }
  return { kind: 'idle' };
}

export function surahRowLine(row: SurahRow): string {
  switch (row.kind) {
    case 'idle':
      return downloadText.downloadSurah;
    case 'downloading':
      return row.bytesTotal > 0 ? downloadText.downloadingOf(formatSize(row.bytes), formatSize(row.bytesTotal)) : downloadText.downloading(row.percent);
    case 'waiting':
      return row.why === 'wifi' ? downloadText.waitingWifi : downloadText.waitingOffline;
    case 'failed':
      return downloadText.failed;
    case 'saved':
      return downloadText.onPhone(formatSize(row.bytes));
    case 'stale':
      return downloadText.stale;
  }
}

const MB = 1024 * 1024;

/** Under 1024 MB in whole megabytes (at least 1), else gigabytes to one decimal. */
export function formatSize(bytes: number): string {
  const mb = bytes / MB;
  if (mb < 1024) return downloadText.sizeMb(Math.max(1, Math.round(mb)));
  return downloadText.sizeGb(Math.round((mb / 1024) * 10) / 10);
}

export type ReciterSummary = {
  /** Surahs wholly on the phone. */
  count: number;
  bytes: number;
  /** Surahs of this recording still to come down (not counting quiet refreshes of saved ones). */
  queued: number;
  /** Surahs whose last try did not finish. */
  failed: number;
};

export function reciterSummary(view: DownloadsView, ref: DownloadRef): ReciterSummary {
  const key = refKey(ref);
  const saved = view.manifests[key]?.surahs ?? {};
  const surahs = Object.values(saved);
  const failed = view.failed[key] ?? [];
  return {
    count: surahs.length,
    bytes: surahs.reduce((sum, s) => sum + s.bytes, 0),
    queued: view.pending.filter((j) => sameRef(j.ref, ref) && !saved[j.chapter] && !failed.includes(j.chapter)).length,
    failed: failed.length,
  };
}

export function reciterLine(summary: ReciterSummary): string {
  return summary.count === 0 ? downloadText.reciterNone : downloadText.reciterSome(summary.count, formatSize(summary.bytes));
}

/** One bead per surah in the reciter's download map. */
export type Bead = 'saved' | 'active' | 'queued' | 'failed' | 'none';

export function surahBeads(view: DownloadsView, ref: DownloadRef): Bead[] {
  const key = refKey(ref);
  const saved = view.manifests[key]?.surahs ?? {};
  const failed = new Set(view.failed[key] ?? []);
  const queued = new Set(view.pending.filter((j) => sameRef(j.ref, ref)).map((j) => j.chapter));
  const active = view.active?.key === key ? view.active.chapter : null;
  return Array.from({ length: 114 }, (_, i) => {
    const c = i + 1;
    if (saved[c]) return 'saved';
    if (c === active) return 'active';
    if (failed.has(c)) return 'failed';
    return queued.has(c) ? 'queued' : 'none';
  });
}

