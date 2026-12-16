import { refKey, type DownloadRef, type SurahDownload } from '../../../../audio/downloads/manifest';
import { formatSize, reciterLine, reciterSummary, surahBeads, surahRow, surahRowLine, type DownloadsView } from '../downloadState';

const DAY = 24 * 60 * 60 * 1000;
const NOW = 1_800_000_000_000;
const ref: DownloadRef = { source: 'qf', id: 7, kind: 'ayah' };
const key = refKey(ref);
const surah = (chapter: number, syncedAt = NOW, bytes = 5 * 1024 * 1024): SurahDownload => ({
  chapter,
  list: [],
  files: [],
  bytes,
  syncedAt,
});
const view = (v: Partial<DownloadsView> = {}): DownloadsView => ({
  manifests: {},
  pending: [],
  active: null,
  waiting: null,
  failed: {},
  ...v,
});

describe('surahRow', () => {
  it('offers a download when nothing is on the phone', () => {
    const row = surahRow(view(), ref, 36, NOW);
    expect(row).toEqual({ kind: 'idle' });
    expect(surahRowLine(row)).toBe('Download this surah for offline');
  });

  it('shows how far the surah has come, and 0 while queued', () => {
    const job = { ref, chapter: 36 };
    const active = { key, chapter: 36, done: 3, total: 4, fraction: 0.8, bytes: 0, bytesTotal: 0 };
    expect(surahRow(view({ pending: [job], active }), ref, 36, NOW)).toEqual({ kind: 'downloading', percent: 80, bytes: 0, bytesTotal: 0 });
    expect(surahRowLine(surahRow(view({ pending: [job], active }), ref, 36, NOW))).toBe('Downloading, 80%');
    const big = { ...active, done: 0, total: 1, fraction: 0.25, bytes: 67 * 1024 * 1024, bytesTotal: 268 * 1024 * 1024 };
    expect(surahRowLine(surahRow(view({ pending: [job], active: big }), ref, 36, NOW))).toBe('Downloading, 67 MB of 268 MB');
    const queued = surahRow(view({ pending: [job] }), ref, 36, NOW);
    expect(surahRowLine(queued)).toBe('Downloading, 0%');
  });

  it('says what it is waiting for', () => {
    const pending = [{ ref, chapter: 36 }];
    expect(surahRowLine(surahRow(view({ pending, waiting: 'wifi' }), ref, 36, NOW))).toBe('Waiting for Wi-Fi');
    expect(surahRowLine(surahRow(view({ pending, waiting: 'offline' }), ref, 36, NOW))).toBe('Waiting for a connection');
  });

  it('asks for another try when the last one did not finish', () => {
    const row = surahRow(view({ pending: [{ ref, chapter: 36 }], failed: { [key]: [36] } }), ref, 36, NOW);
    expect(surahRowLine(row)).toBe("Couldn't finish. Tap to try again.");
  });

  it('shows the size of a surah on the phone', () => {
    const row = surahRow(view({ manifests: { [key]: { ref, surahs: { 36: surah(36) } } } }), ref, 36, NOW);
    expect(row).toEqual({ kind: 'saved', bytes: 5 * 1024 * 1024, kept: false });
    expect(surahRowLine(row)).toBe('On your phone · 5 MB');
  });

  it('asks for a connection once the saved list is more than 7 days old', () => {
    const row = surahRow(view({ manifests: { [key]: { ref, surahs: { 36: surah(36, NOW - 8 * DAY) } } } }), ref, 36, NOW);
    expect(surahRowLine(row)).toBe('Connect to refresh your downloads');
  });

  it('keeps recordings apart', () => {
    const other: DownloadRef = { source: 'mp3quran', id: 7, kind: 'chapter' };
    expect(surahRow(view({ manifests: { [key]: { ref, surahs: { 36: surah(36) } } } }), other, 36, NOW)).toEqual({ kind: 'idle' });
  });
});

describe('formatSize', () => {
  it('rounds to whole megabytes under 1024 MB, else gigabytes to one decimal', () => {
    expect(formatSize(1)).toBe('1 MB');
    expect(formatSize(12.4 * 1024 * 1024)).toBe('12 MB');
    expect(formatSize(1023 * 1024 * 1024)).toBe('1,023 MB');
    expect(formatSize(1.56 * 1024 * 1024 * 1024)).toBe('1.6 GB');
  });
});

describe('reciterLine', () => {
  it('counts the surahs on the phone and their size', () => {
    expect(reciterLine(reciterSummary(view(), ref))).toBe('Nothing on your phone yet');
    const manifests = { [key]: { ref, surahs: { 1: surah(1), 36: surah(36) } } };
    expect(reciterLine(reciterSummary(view({ manifests }), ref))).toBe('On your phone: 2 surahs, 10 MB');
    const one = { [key]: { ref, surahs: { 36: surah(36) } } };
    expect(reciterLine(reciterSummary(view({ manifests: one }), ref))).toBe('On your phone: 1 surah, 5 MB');
  });
});

describe('Al-Fatihah for the basmala', () => {
  it('is kept, with no Remove, while other surahs of a Quran.com ayah reciter are on the phone', () => {
    const both = view({ manifests: { [key]: { ref, surahs: { 1: surah(1), 36: surah(36) } } } });
    expect(surahRow(both, ref, 1, NOW)).toEqual({ kind: 'saved', bytes: 5 * 1024 * 1024, kept: true });
    expect(surahRow(both, ref, 36, NOW)).toEqual({ kind: 'saved', bytes: 5 * 1024 * 1024, kept: false });
    const alone = view({ manifests: { [key]: { ref, surahs: { 1: surah(1) } } } });
    expect(surahRow(alone, ref, 1, NOW)).toMatchObject({ kept: false });
  });
});

describe('surahs that could not finish', () => {
  it('are counted apart from the queue', () => {
    const summary = reciterSummary(view({ failed: { [key]: [2, 3] }, pending: [{ ref, chapter: 4 }] }), ref);
    expect(summary).toMatchObject({ queued: 1, failed: 2 });
  });
});

describe('surahBeads', () => {
  it('marks each of the 114 surahs: on the phone, coming down, queued, failed or not wanted', () => {
    const v = view({
      manifests: { [key]: { ref, surahs: { 1: surah(1) } } },
      pending: [2, 3, 4].map((chapter) => ({ ref, chapter })),
      active: { key, chapter: 2, done: 0, total: 1, fraction: 0.1, bytes: 1, bytesTotal: 10 },
      failed: { [key]: [4] },
    });
    const beads = surahBeads(v, ref);
    expect(beads).toHaveLength(114);
    expect(beads.slice(0, 5)).toEqual(['saved', 'active', 'queued', 'failed', 'none']);
  });
});

