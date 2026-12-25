import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import * as Font from 'expo-font';
import {
  __resetQcfFontsForTests,
  ensureQcfFont,
  getQcfFontStatus,
  prefetchQcfFonts,
  qcfFontFamily,
  qcfFontUrl,
  QCF_HOLD_MS,
  retryDelayMs,
  useHoldForQcfFont,
  useQcfPageFont,
} from '../qcfFont';
import {
  fitQcfPageBox,
  QCF_LINE_RATIO,
  QCF_OPENING_LINE_EM,
  QCF_REGULAR_LINE_EM,
  QCF_WIDE_PAGE_EM,
} from '../mushafLayout';
import { getMushafStyle, MUSHAF_STYLE_IDS } from '../mushafStyles';
import { SurahBanner } from '../SurahBanner';
import { SURAH_NAME_FONT, surahNameGlyph } from '../surahNameGlyph';

jest.mock('expo-font', () => ({
  isLoaded: jest.fn(() => false),
  loadAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-file-system', () => {
  const created = new Set<string>();
  const fileContents = new Map<string, string>();
  return {
    Paths: { cache: '/tmp/test-cache' },
    Directory: class {
      exists = false;
      uri: string;
      constructor(...parts: string[]) {
        this.uri = parts.join('/');
        this.exists = created.has(this.uri);
      }
      create() {
        created.add(this.uri);
        this.exists = true;
      }
      static listing: { name: string; size: number }[] | null = null;
      get list() {
        const listing = (this.constructor as unknown as { listing: { name: string; size: number }[] | null }).listing;
        return listing ? () => listing : undefined;
      }
    },
    File: class {
      exists = false;
      size = 0;
      modificationTime = 0;
      uri: string;
      constructor(dir: { uri: string }, name: string) {
        this.uri = `${dir.uri}/${name}`;
        this.exists = fileContents.has(this.uri);
      }
      write(content: string) {
        fileContents.set(this.uri, content);
        this.exists = true;
      }
      async text() {
        return fileContents.get(this.uri) ?? '';
      }
      static downloadFileAsync: jest.Mock = jest.fn(async (_url: string, target: { uri: string }) => ({ uri: target.uri }));
    },
  };
});

beforeEach(() => {
  __resetQcfFontsForTests();
  jest.clearAllMocks();
});

describe('QCF V2 page font loader', () => {
  it('formats font family names and Quran Foundation CDN URLs cleanly', () => {
    expect(qcfFontFamily(1)).toBe('QCF2P001');
    expect(qcfFontFamily(42)).toBe('QCF2P042');
    expect(qcfFontFamily(604)).toBe('QCF2P604');
    expect(qcfFontUrl(3)).toBe('https://verses.quran.foundation/fonts/quran/hafs/v2/ttf/p3.ttf');
  });

  it('rejects out-of-range page numbers without touching the network', async () => {
    expect(await ensureQcfFont(0)).toBe(false);
    expect(await ensureQcfFont(605)).toBe(false);
    expect(Font.loadAsync).not.toHaveBeenCalled();
  });

  it('deduplicates concurrent loads for the same page and marks status loaded', async () => {
    const [a, b] = await Promise.all([ensureQcfFont(3), ensureQcfFont(3)]);
    expect(a).toBe(true);
    expect(b).toBe(true);
    expect(Font.loadAsync).toHaveBeenCalledTimes(1);
    expect(Font.loadAsync).toHaveBeenCalledWith({ QCF2P003: '/tmp/test-cache/qcf-v2/p3.ttf' });
    expect(getQcfFontStatus(3)).toBe('loaded');
  });

  it('recovers cleanly when font loading fails so fallback UthmanicHafs stays active', async () => {
    (Font.loadAsync as jest.Mock).mockRejectedValueOnce(new Error('offline'));
    expect(await ensureQcfFont(7)).toBe(false);
    expect(getQcfFontStatus(7)).toBe('error');
  });

  it('waits longer after each failed font load instead of retrying at once', async () => {
    (Font.loadAsync as jest.Mock).mockRejectedValue(new Error('offline'));
    expect(await ensureQcfFont(9)).toBe(false);
    expect(retryDelayMs(9)).toBe(5_000);
    expect(await ensureQcfFont(9)).toBe(false);
    expect(retryDelayMs(9)).toBe(10_000);
    for (let i = 0; i < 10; i += 1) await ensureQcfFont(9);
    expect(retryDelayMs(9)).toBe(5 * 60_000);
    (Font.loadAsync as jest.Mock).mockImplementation(async () => undefined);
    expect(await ensureQcfFont(9)).toBe(true);
    expect(retryDelayMs(9)).toBe(5_000);
  });

  it('does not hammer a failing page: the hook retries only after the pause', async () => {
    jest.useFakeTimers();
    try {
      (Font.loadAsync as jest.Mock).mockRejectedValue(new Error('offline'));
      await renderHook(() => useQcfPageFont(11, true));
      await act(async () => {});
      expect(getQcfFontStatus(11)).toBe('error');
      const tries = (Font.loadAsync as jest.Mock).mock.calls.length;
      await act(async () => { jest.advanceTimersByTime(4_000); });
      expect((Font.loadAsync as jest.Mock).mock.calls.length).toBe(tries);
      await act(async () => { jest.advanceTimersByTime(1_500); });
      expect((Font.loadAsync as jest.Mock).mock.calls.length).toBe(tries + 1);
    } finally {
      jest.useRealTimers();
      (Font.loadAsync as jest.Mock).mockImplementation(async () => undefined);
    }
  });

  it('holds a page blank briefly while its saved font loads, so it draws once in its own face', async () => {
    let finish: () => void = () => {};
    (Font.loadAsync as jest.Mock).mockImplementationOnce(() => new Promise<void>((done) => { finish = done; }));
    const hook = await renderHook(() => {
      useQcfPageFont(21, true);
      return useHoldForQcfFont(21, true);
    });
    expect(hook.result.current).toBe(true);
    await act(async () => finish());
    expect(getQcfFontStatus(21)).toBe('loaded');
    expect(hook.result.current).toBe(false);
  });

  it('stops holding after a moment when the font is slow, and shows the stand-in face', async () => {
    jest.useFakeTimers();
    try {
      (Font.loadAsync as jest.Mock).mockImplementationOnce(() => new Promise<void>(() => {}));
      const hook = await renderHook(() => {
        useQcfPageFont(22, true);
        return useHoldForQcfFont(22, true);
      });
      expect(hook.result.current).toBe(true);
      await act(async () => { jest.advanceTimersByTime(QCF_HOLD_MS + 10); });
      expect(hook.result.current).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });

  it('never holds a page that does not use the page fonts', async () => {
    const hook = await renderHook(() => useHoldForQcfFont(23, false));
    expect(hook.result.current).toBe(false);
  });

  it('prefetches current page and immediate neighbours within 1..604 bounds', async () => {
    prefetchQcfFonts(1);
    // The pages download one after another, and each is checked on disk before it registers.
    for (let turn = 0; turn < 60; turn += 1) await Promise.resolve();
    const loadedFamilies = (Font.loadAsync as jest.Mock).mock.calls.map(([map]) => Object.keys(map)[0]);
    expect(loadedFamilies.sort()).toEqual(['QCF2P001', 'QCF2P002', 'QCF2P003']);
  });
});

describe('fitQcfPageBox', () => {
  it('sizes a 15-line regular page to the 16.05em measure without overflowing width or height', () => {
    const lines = Array.from({ length: 15 }, (_, i) => ({ key: `line-3:${i + 1}`, words: 9 }));
    const fit = fitQcfPageBox({
      pageNumber: 3,
      lines,
      availableWidth: 340,
      availableHeight: 680,
      maxFontSize: 32,
    });
    expect(fit.fontSize).toBeCloseTo((340 * 0.98) / QCF_REGULAR_LINE_EM, 4);
    expect(fit.lineBox).toBeCloseTo(fit.fontSize * QCF_LINE_RATIO, 4);
    expect(fit.blockHeight).toBeLessThanOrEqual(680.5);
    expect(fit.lines.every((l) => l.align === 'justify' && l.gap === 0 && l.scaleX === 1)).toBe(true);
  });

  it('keeps the widest printed line inside the 98% column on the pages with a line wider than 16.05em', () => {
    // Measured from the page fonts: p72 line 10, p254 line 7 and p575 line 12 are wider than a
    // typical full line, so a 16.05em measure would push them to 99.9% of the column and beyond.
    for (const [pageNumber, widestEm] of Object.entries(QCF_WIDE_PAGE_EM) as [string, number][]) {
      const lines = Array.from({ length: 15 }, (_, i) => ({ key: `line-${pageNumber}:${i + 1}`, words: 9 }));
      const fit = fitQcfPageBox({
        pageNumber: Number(pageNumber),
        lines,
        availableWidth: 340,
        availableHeight: 680,
        maxFontSize: 32,
      });
      expect(widestEm).toBeGreaterThan(QCF_REGULAR_LINE_EM);
      expect(widestEm * fit.fontSize).toBeLessThanOrEqual(340 * 0.98 + 1e-6);
      expect(fit.widest).toBeCloseTo(widestEm * fit.fontSize, 4);
    }
    // A page without a wide line keeps the shared measure, so the font size does not jump between pages.
    const plain = fitQcfPageBox({ pageNumber: 3, lines: [{ key: 'a', words: 9 }], availableWidth: 340, maxFontSize: 32 });
    expect(plain.fontSize).toBeCloseTo((340 * 0.98) / QCF_REGULAR_LINE_EM, 4);
  });

  it('uses the 12.4em measure and centred lines for opening pages 1 and 2', () => {
    const lines = Array.from({ length: 7 }, (_, i) => ({ key: `line-1:${i + 2}`, words: 5, centered: true }));
    const fit = fitQcfPageBox({
      pageNumber: 1,
      lines,
      headers: 1,
      availableWidth: 340,
      availableHeight: 640,
      maxFontSize: 32,
    });
    expect(fit.fontSize).toBeCloseTo((340 * 0.98) / QCF_OPENING_LINE_EM, 4);
    expect(fit.lines.every((l) => l.align === 'center')).toBe(true);
  });

  it('fits surah-heavy page 603 (3 headers + 9 lines) inside the vertical block', () => {
    const lines = Array.from({ length: 9 }, (_, i) => ({ key: `line-603:${i + 1}`, words: 9, centered: i === 5 || i === 8 }));
    const fit = fitQcfPageBox({
      pageNumber: 603,
      lines,
      headers: 3,
      availableWidth: 340,
      availableHeight: 620,
      maxFontSize: 32,
    });
    expect(fit.blockHeight).toBeLessThanOrEqual(620.5);
    expect(fit.lines[5]?.align).toBe('center');
    expect(fit.lines[6]?.align).toBe('justify');
  });
});

describe('Mushaf themes', () => {
  it('provides light, floral, warm parchment, and glare-free night themes', () => {
    expect(MUSHAF_STYLE_IDS).toEqual(['green', 'cyan', 'warm', 'night']);
    expect(getMushafStyle('night').isDark).toBe(true);
    expect(getMushafStyle('night').page).toBe('#15171A');
    expect(getMushafStyle('night').ink).toBe('#EDE9E1');
    expect(getMushafStyle('warm').isDark).toBe(false);
  });

  it.each(MUSHAF_STYLE_IDS)('renders SurahBanner in %s style with centered UthmanicHafs calligraphy', async (styleId) => {
    const style = getMushafStyle(styleId);
    await render(React.createElement(SurahBanner, { name: 'سُورَةُ البقرة ', height: 38, style }));
    const title = screen.getByText('سُورَةُ البقرة');
    const textStyle = StyleSheet.flatten(title.props.style);
    expect(textStyle.fontFamily).toBe('UthmanicHafs');
    expect(textStyle.textAlign).toBe('center');
    expect(textStyle.color).toBe(style.bannerNameInk);
  });

  it.each(MUSHAF_STYLE_IDS)('draws the real calligraphic name, centred, when the surah is known (%s)', async (styleId) => {
    const style = getMushafStyle(styleId);
    await render(React.createElement(SurahBanner, { name: 'سُورَةُ يس', chapterId: 36, height: 38, style }));
    const glyph = screen.getByTestId('surah-banner-glyph', { includeHiddenElements: true });
    const textStyle = StyleSheet.flatten(glyph.props.style);
    expect(glyph.props.children).toBe(surahNameGlyph(36));
    expect(textStyle.fontFamily).toBe(SURAH_NAME_FONT);
    expect(textStyle.textAlign).toBe('center');
    expect(textStyle.color).toBe(style.bannerNameInk);
    expect(screen.queryByText('سُورَةُ يس')).toBeNull();
    // Still read out as the surah's name.
    expect(screen.getByLabelText('سُورَةُ يس')).toBeTruthy();
  });

  it.each([
    'سُورَةُ ق',
    'سُورَةُ طه',
    'سُورَةُ الفاتحة',
    'سُورَةُ آل عمران',
    'سُورَةُ الممتحنة',
    'سُورَةُ المنافقون',
  ])('scales SurahBanner calligraphy cleanly for %s without clipping', async (name) => {
    const style = getMushafStyle('green');
    await render(React.createElement(SurahBanner, { name, height: 38, style }));
    const title = screen.getByText(name);
    const textStyle = StyleSheet.flatten(title.props.style);
    expect(textStyle.fontSize).toBeGreaterThanOrEqual(11.5);
    expect(textStyle.lineHeight).toBeLessThanOrEqual(38);
  });
});

describe('Offline Mushaf Pack Downloader', () => {
  it('defines contiguous 30-Juz page ranges spanning all 604 pages', () => {
    const { JUZ_PAGE_RANGES, pagesForJuz, juzForPage } = require('../qcfFont');
    expect(JUZ_PAGE_RANGES).toHaveLength(30);
    expect(JUZ_PAGE_RANGES[0].startPage).toBe(1);
    expect(JUZ_PAGE_RANGES[29].endPage).toBe(604);

    // Verify continuity: each Juz starts immediately after the previous one
    for (let i = 1; i < 30; i++) {
      expect(JUZ_PAGE_RANGES[i].startPage).toBe(JUZ_PAGE_RANGES[i - 1].endPage + 1);
    }

    expect(pagesForJuz(1)).toHaveLength(21);
    expect(pagesForJuz(1)[0]).toBe(1);
    expect(pagesForJuz(1)[20]).toBe(21);

    expect(juzForPage(1)).toBe(1);
    expect(juzForPage(22)).toBe(2);
    expect(juzForPage(604)).toBe(30);
  });

  it('downloads an entire Juz font pack and reports completion', async () => {
    const { downloadJuzFonts, isQcfJuzCached, getOfflineMushafStats } = require('../qcfFont');
    const ok = await downloadJuzFonts(1);
    expect(ok).toBe(true);
    expect(isQcfJuzCached(1)).toBe(true);
    const stats = getOfflineMushafStats();
    expect(stats.downloadedCount).toBeGreaterThanOrEqual(21);
  });

  it('returns referentially stable snapshots from getOfflineMushafStats for useSyncExternalStore', async () => {
    const { getOfflineMushafStats, downloadJuzFonts } = require('../qcfFont');
    const first = getOfflineMushafStats();
    const second = getOfflineMushafStats();
    expect(Object.is(first, second)).toBe(true);

    await downloadJuzFonts(1);
    const afterDownload = getOfflineMushafStats();
    const afterDownloadSecond = getOfflineMushafStats();
    expect(Object.is(afterDownload, afterDownloadSecond)).toBe(true);
    expect(afterDownload.downloadedCount).toBe(21);
  });

  it('reads the saved pages from one directory listing, not a file check per page', () => {
    const fsMod = require('expo-file-system');
    const { getOfflineMushafStats, isQcfJuzCached, isQcfPageCached, clearQcfFontCache, pagesForJuz } = require('../qcfFont');
    new fsMod.Directory(fsMod.Paths.cache, 'qcf-v2').create();
    const juz30 = pagesForJuz(30);
    fsMod.Directory.listing = [
      ...juz30.map((p: number) => ({ name: `p${p}.ttf`, size: 80_000 })),
      { name: 'p1.ttf', size: 12 }, // a cut-off download does not count
      { name: 'p2_t20.json', size: 5_000 },
    ];
    const fileChecks = jest.spyOn(fsMod, 'File');
    try {
      expect(getOfflineMushafStats().downloadedCount).toBe(juz30.length);
      expect(isQcfJuzCached(30)).toBe(true);
      expect(isQcfJuzCached(1)).toBe(false);
      expect(isQcfPageCached(1)).toBe(false);
      expect(fileChecks).not.toHaveBeenCalled();
      // Clearing forgets the listing, so the count drops at once.
      fsMod.Directory.listing = [];
      void clearQcfFontCache();
      expect(getOfflineMushafStats().downloadedCount).toBe(0);
    } finally {
      fileChecks.mockRestore();
      fsMod.Directory.listing = null;
    }
  });

  it('saves a pack without registering its fonts, and does not count a font past its 7 days', async () => {
    const fsMod = require('expo-file-system');
    const { downloadJuzFonts, getOfflineMushafStats, clearQcfFontCache } = require('../qcfFont');
    await downloadJuzFonts(1);
    expect(Font.loadAsync).not.toHaveBeenCalled();
    await clearQcfFontCache();
    new fsMod.Directory(fsMod.Paths.cache, 'qcf-v2').create();
    const day = 24 * 60 * 60 * 1000;
    fsMod.Directory.listing = [
      { name: 'p1.ttf', size: 2_000_000, modificationTime: Date.now() - day },
      { name: 'p2.ttf', size: 2_000_000, modificationTime: Date.now() - 8 * day },
    ];
    try {
      expect(getOfflineMushafStats()).toMatchObject({ downloadedCount: 1, totalSizeMb: 2 });
    } finally {
      fsMod.Directory.listing = null;
    }
  });

  it('turns SurahBanner into a smart surah selection chip when onPress is provided', async () => {
    const onPress = jest.fn();
    const style = getMushafStyle('green');
    await render(React.createElement(SurahBanner, { name: 'سُورَةُ الفاتحة', height: 38, style, onPress }));
    const chip = screen.getByRole('button', { name: /الفاتحة, surah and juz map$/ });
    expect(chip).toBeTruthy();
    await fireEvent.press(chip);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
