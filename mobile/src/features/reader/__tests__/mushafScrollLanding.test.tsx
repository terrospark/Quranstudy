/**
 * "It still opens the middle of a random surah": every way into Mushaf Scroll must stand on the
 * picked ayah's line (ayah 1 for a bare surah), with the header naming that surah.
 * The FlashList landing itself is covered in src/ui/__tests__/flashListInitialScrollFix.test.ts.
 */
import { forwardRef, useImperativeHandle, type ComponentProps } from 'react';
import { act, render, renderHook } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useChapters, useVersesByPage } from '../../../api/queries';
import type { Chapter, ChapterRead } from '../../../api/types';
import { chapterReads } from '../../../api/reading';
import { surahSubtitle } from '../../read/surahSubtitle';
import { groupMushafPages } from '../mushafPages';
import { FreeroamReader } from '../FreeroamReader';
import { startingPlace } from '../ReadingModeSwitch';
import { useOpenedSurah } from '../freeroam/useOpenedSurah';
import { MUSHAF_HEADER_UNITS } from '../mushafLayout';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 3, fontScale: 1 }),
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), replace: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn(), warn: jest.fn() } }));
jest.mock('../../../ui/a11y', () => ({
  useA11y: () => ({ reduceMotion: true, reduceTransparency: false }),
  useGlassOn: () => true,
  useIsActive: () => true,
}));
jest.mock('../../../api/queries', () => ({
  useChapters: jest.fn(),
  useVersesByPage: jest.fn(),
  prefetchAdjacentPages: jest.fn(),
  versesByPageQuery: (page: number) => ({ queryKey: ['page', page] }),
}));
jest.mock('../mushafPages', () => ({ ...jest.requireActual('../mushafPages'), groupMushafPages: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
// The header names the surah; capture what it is told.
const mockHeaderNames: string[] = [];
const mockHeaderProps: Record<string, unknown>[] = [];
jest.mock('../freeroam/FreeroamHeader', () => ({
  FreeroamHeader: (p: { chapterName: string }) => {
    mockHeaderNames.push(p.chapterName);
    mockHeaderProps.push(p);
    return null;
  },
}));

// ---- a FlashList stand-in: pages of a fixed, measured height, driven by hand ------------------
const MOCK_PAGE = 1000;
// paddingTop in the content: the header height FreeroamReader sets in this harness (it equals the view top),
// so FlashList's initial scroll (viewOffset -header) puts page i at offset i * MOCK_PAGE.
const MOCK_FIRST_ITEM_OFFSET = 163;
type ListProps = {
  initialScrollIndex?: number;
  scrollsToTop?: boolean;
  renderItem: (info: { item: number }) => React.ReactElement<{ onVersePress: unknown }>;
  onScrollBeginDrag: () => void;
  onScroll: (e: unknown) => void;
  onViewableItemsChanged: (info: { viewableItems: { item: number }[] }) => void;
};
let mockListProps: ListProps | null = null;
const mockMeasured = { current: true };
const mockScrollToOffset = jest.fn();
const mockScrollToIndex = jest.fn();
jest.mock('@shopify/flash-list', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require('react');
  return {
    // eslint-disable-next-line react/display-name
    FlashList: React.forwardRef((props: ListProps, ref: unknown) => {
      mockListProps = props;
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('react').useImperativeHandle(ref, () => ({
        getLayout: (i: number) => ({ y: i * MOCK_PAGE, height: MOCK_PAGE, isHeightMeasured: mockMeasured.current }),
        getFirstItemOffset: () => MOCK_FIRST_ITEM_OFFSET,
        getFirstVisibleIndex: () => props.initialScrollIndex ?? 0,
        scrollToOffset: mockScrollToOffset,
        scrollToIndex: mockScrollToIndex,
      }));
      return null;
    }),
  };
});
void forwardRef;
void useImperativeHandle;

// Page 293 (Madani): the last ayat of Al-Isra (17:105-111) fill the top 7 lines, Al-Kahf starts on line 8.
const tok = (c: number, v: number) => ({ key: `${c}:${v}:1`, verseKey: `${c}:${v}`, verseNumber: v, marker: false });
const PAGE_293_LINES = [
  ...[105, 106, 107, 108, 109, 110, 111].map((v) => ({ verseKeys: [`17:${v}`], tokens: [tok(17, v)] })),
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((v) => ({ verseKeys: [`18:${v}`], tokens: [tok(18, v)] })),
];

const chapter = (id: number, nameSimple: string, versesCount: number, firstPage: number): Chapter =>
  ({ id, nameSimple, nameArabic: '', translatedName: '', versesCount, revelationPlace: 'makkah', firstPage, bismillahPre: true }) as unknown as Chapter;
const ISRA = chapter(17, 'Al-Isra', 111, 282);
const KAHF = chapter(18, 'Al-Kahf', 110, 293);

const base = {
  chapter: 18, script: 'uthmani', tajweed: false, fontScale: 1, readerStyle: 'classic', highlightStyle: 'box',
  startingVerseKey: null, bottom: 80, onClose: jest.fn(), onOpenMap: jest.fn(), onSwitchLayout: jest.fn(),
} as unknown as ComponentProps<typeof FreeroamReader>;
const wrap = (el: React.ReactElement) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
    {el}
  </SafeAreaProvider>
);

/** The native list lands where FlashList's initial scroll puts it: page `index` top under the header. */
async function landAtInitialIndex() {
  const index = mockListProps!.initialScrollIndex ?? 0;
  await act(async () => {
    mockListProps!.onScroll({ nativeEvent: { contentOffset: { x: 0, y: index * MOCK_PAGE }, contentSize: { height: 604 * MOCK_PAGE } } });
    mockListProps!.onViewableItemsChanged({ viewableItems: [{ item: index + 1 }, { item: index + 2 }] });
  });
}

describe('Mushaf Scroll: where each entry point lands', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockHeaderNames.length = 0;
    mockScrollToOffset.mockClear();
    mockScrollToIndex.mockClear();
    mockListProps = null;
    mockMeasured.current = true;
    (useChapters as jest.Mock).mockReturnValue({ data: [ISRA, KAHF] });
    (useVersesByPage as jest.Mock).mockReturnValue({ data: [{}] });
    (groupMushafPages as jest.Mock).mockImplementation(() => [{ pageNumber: 293, juzNumber: 15, verseKeys: ['17:105'], lines: PAGE_293_LINES }]);
  });
  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('a tap on the clock or blank glass at the top never sends the Learner to page 1', async () => {
    await render(wrap(<FreeroamReader {...base} />));
    expect(mockListProps!.scrollsToTop).toBe(false);
  });

  it('reading on to the next page gives the mounted pages and the header the same handlers, so they do not redraw', async () => {
    await render(wrap(<FreeroamReader {...base} />));
    await landAtInitialIndex();
    const press = mockListProps!.renderItem({ item: 293 }).props.onVersePress;
    const before = mockHeaderProps[mockHeaderProps.length - 1];
    await act(async () => {
      mockListProps!.onScroll({ nativeEvent: { contentOffset: { x: 0, y: 293 * MOCK_PAGE }, contentSize: { height: 604 * MOCK_PAGE } } });
      mockListProps!.onViewableItemsChanged({ viewableItems: [{ item: 294 }] });
    });
    const after = mockHeaderProps[mockHeaderProps.length - 1];
    expect(after.page).not.toBe(before.page);
    expect(mockListProps!.renderItem({ item: 293 }).props.onVersePress).toBe(press);
    for (const name of ['onBack', 'onOpenJuz', 'onOpenPage', 'onOpenSurah', 'onReveal']) expect(after[name]).toBe(before[name]);
  });

  const lastOffset = () => mockScrollToOffset.mock.calls[mockScrollToOffset.mock.calls.length - 1]?.[0].offset as number;

  it('a bare pick (/reader/18: surah list, in-reader map) stands on Al-Kahf 18:1 and names Al-Kahf', async () => {
    const onVerseInView = jest.fn();
    await render(wrap(<FreeroamReader {...base} onVerseInView={onVerseInView} />));
    await landAtInitialIndex();
    await act(async () => void jest.advanceTimersByTime(200));
    expect(mockListProps!.initialScrollIndex).toBe(292);
    // Below the top of page 293, where Al-Isra's last ayat sit.
    expect(lastOffset()).toBeGreaterThan(292 * MOCK_PAGE);
    expect(mockHeaderNames[mockHeaderNames.length - 1]).toBe('Al-Kahf');
    expect(onVerseInView).toHaveBeenLastCalledWith(18, 1);
  });

  it('/reader/18?verse=1 (saved place, Continue, search, NowPlaying, lesson) also stands on Al-Kahf, not Al-Isra', async () => {
    const onVerseInView = jest.fn();
    await render(wrap(<FreeroamReader {...base} initialVerse={1} onVerseInView={onVerseInView} />));
    await landAtInitialIndex();
    await act(async () => void jest.advanceTimersByTime(200));
    expect(lastOffset()).toBeGreaterThan(292 * MOCK_PAGE);
    expect(mockHeaderNames[mockHeaderNames.length - 1]).toBe('Al-Kahf');
    expect(onVerseInView).toHaveBeenLastCalledWith(18, 1);
  });

  it('?verse=3 stands on the line of 18:3, further down than 18:1', async () => {
    await render(wrap(<FreeroamReader {...base} />));
    await act(async () => void jest.advanceTimersByTime(200));
    const ayahOne = lastOffset();
    mockScrollToOffset.mockClear();
    const onVerseInView = jest.fn();
    await render(wrap(<FreeroamReader {...base} initialVerse={3} onVerseInView={onVerseInView} />));
    await act(async () => void jest.advanceTimersByTime(200));
    expect(lastOffset()).toBeGreaterThan(ayahOne);
    expect(onVerseInView).toHaveBeenLastCalledWith(18, 3);
  });

  it('a bookmark link (?page=293&verse=3, in-reader map) stands on 18:3, not on the page top in Al-Isra', async () => {
    const onVerseInView = jest.fn();
    await render(wrap(<FreeroamReader {...base} initialPage={293} initialVerse={3} onVerseInView={onVerseInView} />));
    await landAtInitialIndex();
    await act(async () => void jest.advanceTimersByTime(200));
    expect(lastOffset()).toBeGreaterThan(292 * MOCK_PAGE);
    expect(mockHeaderNames[mockHeaderNames.length - 1]).toBe('Al-Kahf');
    expect(onVerseInView).toHaveBeenLastCalledWith(18, 3);
  });

  it('a page link (?page=293) opens at the top of the page and does not scroll', async () => {
    await render(wrap(<FreeroamReader {...base} initialPage={293} />));
    await landAtInitialIndex();
    await act(async () => void jest.advanceTimersByTime(200));
    expect(mockScrollToOffset).not.toHaveBeenCalled();
  });

  it('scrolls again after FlashList\'s initial-scroll window, to the same place', async () => {
    await render(wrap(<FreeroamReader {...base} />));
    await act(async () => void jest.advanceTimersByTime(200));
    expect(mockScrollToOffset).toHaveBeenCalledTimes(2);
    expect(mockScrollToOffset.mock.calls[1][0]).toEqual(mockScrollToOffset.mock.calls[0][0]);
  });

  it('waits for the page to be measured rather than scrolling to an estimate', async () => {
    mockMeasured.current = false;
    await render(wrap(<FreeroamReader {...base} />));
    await act(async () => void jest.advanceTimersByTime(200));
    expect(mockScrollToOffset).not.toHaveBeenCalled();
    mockMeasured.current = true;
    await act(async () => void jest.advanceTimersByTime(300));
    expect(lastOffset()).toBeGreaterThan(292 * MOCK_PAGE);
  });
});

describe('useOpenedSurah: the learner is never yanked, and the settle lands on the line', () => {
  // Page 293 at index 292; Al-Kahf 18:5 is on line 12 of 15.
  type Layout = { y: number; height: number; isHeightMeasured?: boolean };
  const layout = { current: { y: 292 * MOCK_PAGE, height: MOCK_PAGE, isHeightMeasured: true } as Layout };
  const scrollToOffset = jest.fn();
  const listRef = {
    current: { getLayout: () => layout.current, getFirstItemOffset: () => MOCK_FIRST_ITEM_OFFSET, scrollToOffset } as never,
  };
  const mount = (verse = 5) =>
    renderHook(
      (p: { viewTop: number; currentPage: number }) =>
        useOpenedSurah({ chapter: 18, verse, page: 293, enabled: true, script: 'uthmani', listRef, viewTop: p.viewTop, currentPage: p.currentPage }),
      { initialProps: { viewTop: 150, currentPage: 293 } },
    );
  const offsets = () => scrollToOffset.mock.calls.map((call) => call[0].offset as number);

  beforeEach(() => {
    jest.useFakeTimers();
    scrollToOffset.mockClear();
    layout.current = { y: 292 * MOCK_PAGE, height: MOCK_PAGE, isHeightMeasured: true };
    (useVersesByPage as jest.Mock).mockReturnValue({ data: [{}] });
    (groupMushafPages as jest.Mock).mockImplementation(() => [{ pageNumber: 293, juzNumber: 15, verseKeys: ['17:105'], lines: PAGE_293_LINES }]);
  });
  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('a drag inside the settle window cancels the second scroll', async () => {
    const hook = await mount();
    expect(scrollToOffset).toHaveBeenCalledTimes(1);
    await act(async () => hook.result.current.release());
    await act(async () => void jest.advanceTimersByTime(500));
    expect(scrollToOffset).toHaveBeenCalledTimes(1);
    expect(hook.result.current).toEqual(expect.objectContaining({ chapter: null, verse: null }));
  });

  it('the settle re-reads the page: pages above measured taller move the line, and it follows', async () => {
    await mount();
    layout.current = { ...layout.current, y: layout.current.y + 300 };
    await act(async () => void jest.advanceTimersByTime(200));
    const [first, second] = offsets();
    expect(second).toBe(first + 300);
  });

  it('the header measured late (viewTop moves) inside the window: the settle still runs, under the new header', async () => {
    const hook = await mount();
    await hook.rerender({ viewTop: 170, currentPage: 293 });
    await act(async () => void jest.advanceTimersByTime(200));
    const [first, second] = offsets();
    expect(offsets()).toHaveLength(2);
    expect(second).toBe(first - 20);
  });

  it('an ayah missing from the page lines does not scroll, and is not held as the place', async () => {
    const hook = await mount(99);
    await act(async () => void jest.advanceTimersByTime(3000));
    expect(scrollToOffset).not.toHaveBeenCalled();
    expect(hook.result.current.verse).toBeNull();
  });
});

describe('useOpenedSurah: geometry and churn', () => {
  const scrollToOffset = jest.fn();
  const height = (PAGE_293_LINES.length + MUSHAF_HEADER_UNITS) * 100; // 15 lines + Al-Kahf's banner, 100 a unit
  const listRef = {
    current: { getLayout: () => ({ y: 0, height, isHeightMeasured: true }), getFirstItemOffset: () => 0, scrollToOffset } as never,
  };
  const mount = (chapterId: number, verse: number) =>
    renderHook(
      (p: { n: number }) =>
        useOpenedSurah({ chapter: chapterId, verse, page: 293, enabled: true, script: 'uthmani', listRef, viewTop: 0, currentPage: 293 + p.n * 0 }),
      { initialProps: { n: 0 } },
    );
  beforeEach(() => {
    jest.useFakeTimers();
    scrollToOffset.mockClear();
    (useVersesByPage as jest.Mock).mockReturnValue({ data: [{}] });
    (groupMushafPages as jest.Mock).mockImplementation(() => [{ pageNumber: 293, juzNumber: 15, verseKeys: ['17:105'], lines: [...PAGE_293_LINES] }]);
  });
  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('a surah start puts its banner at the view top, not part way into it', async () => {
    await mount(18, 1);
    expect(scrollToOffset.mock.calls[0][0].offset).toBeCloseTo(7 * 100); // 7 lines of Al-Isra above the banner
  });

  it('an ayah under the banner counts the banner above it', async () => {
    await mount(18, 3);
    expect(scrollToOffset.mock.calls[0][0].offset).toBeCloseTo((9 + MUSHAF_HEADER_UNITS) * 100);
  });

  it('an ayah above the banner is not pushed down by it (17:111 stays in view)', async () => {
    await mount(17, 111);
    expect(scrollToOffset.mock.calls[0][0].offset).toBeCloseTo(6 * 100);
  });

  it('An-Nas (page 604, under Al-Ikhlas and Al-Falaq): lands on its own banner, not the end of Al-Falaq', async () => {
    const p604 = [
      ...[1, 3].map((v) => ({ verseKeys: [`112:${v}`], tokens: [tok(112, v)] })),
      ...[1, 3, 5].map((v) => ({ verseKeys: [`113:${v}`], tokens: [tok(113, v)] })),
      ...[1, 3, 4, 6].map((v) => ({ verseKeys: [`114:${v}`], tokens: [tok(114, v)] })),
    ];
    (groupMushafPages as jest.Mock).mockImplementation(() => [{ pageNumber: 604, lines: p604 }]);
    const unit = 100;
    const pageHeight = (9 + 3 * MUSHAF_HEADER_UNITS) * unit;
    const scroll = jest.fn();
    const ref = { current: { getLayout: () => ({ y: 0, height: pageHeight, isHeightMeasured: true }), getFirstItemOffset: () => 0, scrollToOffset: scroll } as never };
    await renderHook(() =>
      useOpenedSurah({ chapter: 114, verse: 1, page: 604, enabled: true, script: 'uthmani', listRef: ref, viewTop: 0, currentPage: 604 }),
    );
    expect(scroll.mock.calls[0][0].offset).toBeCloseTo((5 + 2 * MUSHAF_HEADER_UNITS) * unit); // An-Nas's banner top
  });

  it('An-Nas at the end of the list: a clamped landing still counts as ours, and a wheel up into Al-Ikhlas lets go', async () => {
    const p604 = [
      ...[1, 3].map((v) => ({ verseKeys: [`112:${v}`], tokens: [tok(112, v)] })),
      ...[1, 3, 5].map((v) => ({ verseKeys: [`113:${v}`], tokens: [tok(113, v)] })),
      ...[1, 3, 4, 6].map((v) => ({ verseKeys: [`114:${v}`], tokens: [tok(114, v)] })),
    ];
    (groupMushafPages as jest.Mock).mockImplementation(() => [{ pageNumber: 604, lines: p604 }]);
    // page 604 at y=10000, 630 tall, header 150: the view can scroll no further than 10086.
    const ref = { current: { getLayout: () => ({ y: 10000, height: 630, isHeightMeasured: true }), getFirstItemOffset: () => 150, scrollToOffset: jest.fn() } as never };
    const hook = await renderHook(() =>
      useOpenedSurah({ chapter: 114, verse: 1, page: 604, enabled: true, script: 'uthmani', listRef: ref, viewTop: 150, currentPage: 604 }),
    );
    await act(async () => hook.result.current.noteOffset(10086)); // FlashList's placement, clamped
    await act(async () => hook.result.current.noteOffset(10086)); // our jump, clamped
    await act(async () => void jest.advanceTimersByTime(300));
    await act(async () => hook.result.current.noteOffset(10086)); // the settle, clamped: still ours
    expect(hook.result.current.chapter).toBe(114);
    await act(async () => hook.result.current.noteOffset(9786)); // the learner wheels up 300 pt, same page
    expect(hook.result.current.chapter).toBeNull();
  });

  it('page words re-delivered as a new object inside the window keep the settle', async () => {
    const hook = await mount(18, 3);
    (useVersesByPage as jest.Mock).mockReturnValue({ data: [{}] });
    await hook.rerender({ n: 1 });
    await act(async () => void jest.advanceTimersByTime(300));
    expect(scrollToOffset).toHaveBeenCalledTimes(2);
  });

  it('an ayah that is not on the page is not held as the place in view', async () => {
    const hook = await mount(18, 999);
    await act(async () => void jest.advanceTimersByTime(300));
    expect(scrollToOffset).not.toHaveBeenCalled();
    expect(hook.result.current).toEqual(expect.objectContaining({ chapter: null, verse: null }));
  });
});

describe('FreeroamReader: a scroll with no drag (web wheel, trackpad, scrollbar, keyboard, VoiceOver) is the learner\'s', () => {
  const scrollTo = (y: number) =>
    act(async () => mockListProps!.onScroll({ nativeEvent: { contentOffset: { x: 0, y }, contentSize: { height: 604 * MOCK_PAGE } } }));
  beforeEach(() => {
    jest.useFakeTimers();
    mockScrollToOffset.mockClear();
    mockListProps = null;
    mockMeasured.current = true;
    (useChapters as jest.Mock).mockReturnValue({ data: [ISRA, KAHF] });
    (useVersesByPage as jest.Mock).mockReturnValue({ data: [{}] });
    (groupMushafPages as jest.Mock).mockImplementation(() => [{ pageNumber: 293, juzNumber: 15, verseKeys: ['17:105'], lines: PAGE_293_LINES }]);
  });
  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('a wheel inside the settle window is not undone, and the place is the learner\'s again', async () => {
    const onVerseInView = jest.fn();
    await render(wrap(<FreeroamReader {...base} initialVerse={3} onVerseInView={onVerseInView} />));
    await landAtInitialIndex();
    const landed = mockScrollToOffset.mock.calls.at(-1)![0].offset as number;
    const n = mockScrollToOffset.mock.calls.length;
    await scrollTo(landed + 200);
    await act(async () => void jest.advanceTimersByTime(500));
    expect(mockScrollToOffset).toHaveBeenCalledTimes(n);
    expect(onVerseInView).not.toHaveBeenLastCalledWith(18, 3);
  });

  it('a wheel while the page is still measuring: when it is measured, the view is not yanked', async () => {
    mockMeasured.current = false;
    await render(wrap(<FreeroamReader {...base} />));
    await landAtInitialIndex();
    await act(async () => void jest.advanceTimersByTime(300));
    await scrollTo(292 * MOCK_PAGE + 700); // well past where 18:1 would land (about +390)
    await act(async () => void jest.advanceTimersByTime(700));
    mockMeasured.current = true;
    await act(async () => void jest.advanceTimersByTime(1000));
    expect(mockScrollToOffset).not.toHaveBeenCalled();
  });

  it('the scroll events of our own jump (and the header tucking after it) do not let go', async () => {
    await render(wrap(<FreeroamReader {...base} initialVerse={3} />));
    await landAtInitialIndex();
    const landed = mockScrollToOffset.mock.calls.at(-1)![0].offset as number;
    await scrollTo(landed);
    await scrollTo(landed + 1);
    await act(async () => void jest.advanceTimersByTime(300));
    expect(mockScrollToOffset).toHaveBeenCalledTimes(2);
  });
});

describe('FreeroamReader: malformed ayah links fall back to the surah start', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockScrollToOffset.mockClear();
    mockListProps = null;
    mockMeasured.current = true;
    (useChapters as jest.Mock).mockReturnValue({ data: [ISRA, KAHF] });
    (useVersesByPage as jest.Mock).mockReturnValue({ data: [{}] });
    (groupMushafPages as jest.Mock).mockImplementation(() => [{ pageNumber: 293, juzNumber: 15, verseKeys: ['17:105'], lines: PAGE_293_LINES }]);
  });
  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it.each([0, Number.NaN, -2])('?verse=%p lands on 18:1 like a bare pick', async (verse) => {
    const onVerseInView = jest.fn();
    await render(wrap(<FreeroamReader {...base} initialVerse={verse} onVerseInView={onVerseInView} />));
    await act(async () => void jest.advanceTimersByTime(300));
    expect(mockScrollToOffset.mock.calls.at(-1)?.[0].offset).toBeGreaterThan(292 * MOCK_PAGE);
    expect(onVerseInView).toHaveBeenLastCalledWith(18, 1);
  });

  it('?verse=999 is never reported as the place in view', async () => {
    const onVerseInView = jest.fn();
    await render(wrap(<FreeroamReader {...base} initialVerse={999} onVerseInView={onVerseInView} />));
    await act(async () => void jest.advanceTimersByTime(300));
    expect(onVerseInView).not.toHaveBeenCalledWith(18, 999);
  });
});

describe('FreeroamReader: a drag in the first 150 ms is not undone', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockScrollToOffset.mockClear();
    mockListProps = null;
    mockMeasured.current = true;
    (useChapters as jest.Mock).mockReturnValue({ data: [ISRA, KAHF] });
    (useVersesByPage as jest.Mock).mockReturnValue({ data: [{}] });
    (groupMushafPages as jest.Mock).mockImplementation(() => [{ pageNumber: 293, juzNumber: 15, verseKeys: ['17:105'], lines: PAGE_293_LINES }]);
  });
  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('closed inside the settle window: nothing scrolls after unmount', async () => {
    const view = await render(wrap(<FreeroamReader {...base} />));
    expect(mockScrollToOffset).toHaveBeenCalledTimes(1);
    await view.unmount();
    await act(async () => void jest.advanceTimersByTime(500));
    expect(mockScrollToOffset).toHaveBeenCalledTimes(1);
  });

  it('a font size change inside the settle window keeps the settle', async () => {
    const view = await render(wrap(<FreeroamReader {...base} />));
    await view.rerender(wrap(<FreeroamReader {...base} fontScale={1.3} />));
    await act(async () => void jest.advanceTimersByTime(300));
    expect(mockScrollToOffset).toHaveBeenCalledTimes(2);
  });

  it('onScrollBeginDrag before the settle: one scroll only, and the place is the learner\'s again', async () => {
    const onVerseInView = jest.fn();
    await render(wrap(<FreeroamReader {...base} initialVerse={3} onVerseInView={onVerseInView} />));
    expect(mockScrollToOffset).toHaveBeenCalledTimes(1);
    await act(async () => mockListProps!.onScrollBeginDrag());
    await act(async () => void jest.advanceTimersByTime(500));
    expect(mockScrollToOffset).toHaveBeenCalledTimes(1);
  });
});

describe('Read tab "next unread"', () => {
  const read = (chapterId: number, n: number, lastVerse: number): ChapterRead => ({ chapter: chapterId, read: n, lastVerse, lastDate: '2026-12-01' });

  it('each row reads its own surah: progress in Al-Baqarah does not move Al-Kahf', () => {
    const reads = chapterReads({ chapters: [read(2, 10, 10)] } as never);
    expect(surahSubtitle(KAHF, reads.get(18)).verse).toBeNull();
    expect(surahSubtitle(chapter(2, 'Al-Baqarah', 286, 2), reads.get(2)).verse).toBe(11);
  });

  it('"next unread" is max(read)+1, not the first gap: one ayah marked late in a surah sends every pick there', () => {
    // 1 ayah read (e.g. a daily portion that crossed into this surah, or one ayah ticked), ayah 100.
    expect(surahSubtitle(KAHF, read(18, 1, 100)).verse).toBe(101);
  });

  it('never points past the surah or at another surah', () => {
    expect(surahSubtitle(KAHF, read(18, 3, 110)).verse).toBe(110);
    expect(surahSubtitle(KAHF, read(18, 110, 110)).verse).toBeNull();
  });
});

describe('carried place', () => {
  it('a place carried from another surah is ignored; same surah it wins over ?verse=', () => {
    expect(startingPlace({ chapter: 2, verse: 255 }, 18, undefined, undefined)).toEqual({ verse: undefined, page: undefined });
    expect(startingPlace({ chapter: 18, verse: 40 }, 18, undefined, undefined)).toEqual({ verse: 40, page: undefined });
  });
});
