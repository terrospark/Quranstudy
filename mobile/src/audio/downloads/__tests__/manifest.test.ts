import type { AyahAudio } from '../../../api/types';
import {
  FRESH_MS,
  REFRESH_AFTER_MS,
  filesOf,
  isFresh,
  needsFatihah,
  needsRefresh,
  refKey,
  totals,
  type Manifest,
  type SurahDownload,
} from '../manifest';

const ayah = (verseKey: string, url: string): AyahAudio => ({ verseKey, url, segments: [] });
const surah = (chapter: number, bytes: number, syncedAt = 0): SurahDownload => ({
  chapter,
  list: [],
  files: [],
  bytes,
  syncedAt,
});

describe('download manifest', () => {
  it('names a reciter folder safely', () => {
    expect(refKey({ source: 'mp3quran', id: 'a b/c', kind: 'chapter' })).toBe('mp3quran-a_b_c-chapter');
    expect(refKey({ source: 'qf', id: 7, kind: 'ayah' })).toBe('qf-7-ayah');
  });

  it('downloads a shared whole-surah file once', () => {
    const list = [ayah('2:1', 'https://x/2.mp3'), ayah('2:2', 'https://x/2.mp3'), ayah('2:3', 'https://x/2.mp3')];
    expect(filesOf(list)).toEqual(['https://x/2.mp3']);
    expect(filesOf([ayah('1:1', 'a'), ayah('1:2', 'b'), ayah('1:3', 'a')])).toEqual(['a', 'b']);
  });

  it('uses a list for 7 days and refreshes it after 3', () => {
    expect(FRESH_MS).toBe(7 * 24 * 60 * 60 * 1000);
    expect(REFRESH_AFTER_MS).toBe(3 * 24 * 60 * 60 * 1000);
    const s = surah(1, 10, 1000);
    expect(isFresh(s, 1000 + FRESH_MS)).toBe(true);
    expect(isFresh(s, 1001 + FRESH_MS)).toBe(false);
    expect(needsRefresh(s, 1000 + REFRESH_AFTER_MS)).toBe(false);
    expect(needsRefresh(s, 1001 + REFRESH_AFTER_MS)).toBe(true);
  });

  it('adds up what a reciter has on the phone', () => {
    const m: Manifest = { ref: { source: 'qf', id: 7, kind: 'ayah' }, surahs: { 1: surah(1, 100), 2: surah(2, 250) } };
    expect(totals(m)).toEqual({ surahs: 2, bytes: 350 });
    expect(totals(undefined)).toEqual({ surahs: 0, bytes: 0 });
  });

  it('needs Al-Fatihah only for Quran.com ayah reciters (the basmala is its first file)', () => {
    expect(needsFatihah({ source: 'qf', id: 7, kind: 'ayah' })).toBe(true);
    expect(needsFatihah({ source: 'qf', id: 7, kind: 'chapter' })).toBe(false);
    expect(needsFatihah({ source: 'mp3quran', id: 'x', kind: 'chapter' })).toBe(false);
    expect(needsFatihah({ source: 'alquranCloud', id: 'x', kind: 'ayah' })).toBe(false);
  });
});
