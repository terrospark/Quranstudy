/**
 * "The Mushaf keeps opening random surahs": the page the Mushaf list shows and the page the reader
 * reports must agree, through rotation, setting toggles, a late opening place, an Arabic (RTL)
 * interface and a change of print.
 */
import type { ComponentProps } from 'react';
import { createRef } from 'react';
import { FlatList, I18nManager } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useChapters, useVersesByPage } from '../../../api/queries';
import type { Chapter } from '../../../api/types';
import { MushafPager, type MushafPagerHandle } from '../MushafPager';
import { FreeroamReader } from '../FreeroamReader';
import { pageForLocation, convertPage, MADANI_EDITION, INDOPAK_16_EDITION } from '../mushafEditions';
import { useReaderSettings } from '../readerSettings';

let mockWindow = { width: 390, height: 844, scale: 3, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), replace: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn(), warn: jest.fn() } }));
jest.mock('../../../ui/a11y', () => ({
  useA11y: () => ({ reduceMotion: false, reduceTransparency: false }),
  useGlassOn: () => true,
  useIsActive: () => true,
}));
jest.mock('../../../api/queries', () => ({
  useVerseRange: () => ({ data: undefined }),
  useChapters: jest.fn(),
  useVersesByPage: jest.fn(),
  prefetchAdjacentPages: jest.fn(),
  versesByPageQuery: (page: number) => ({ queryKey: ['page', page] }),
}));
jest.mock('@shopify/flash-list', () => {
  const actual = jest.requireActual('@shopify/flash-list');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createElement } = require('react');
  return { ...actual, FlashList: jest.fn((props: object) => createElement(actual.FlashList, props)) };
});
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const KAHF: Chapter = {
  id: 18, nameSimple: 'Al-Kahf', nameArabic: '', translatedName: '', versesCount: 110,
  revelationPlace: 'makkah', firstPage: 293, bismillahPre: true,
} as Chapter;

// ---- list position model -------------------------------------------------------------------
type Pos = { instance: object; index: number };
let mounts: Pos[] = [];
let width = 390;
const listIndexNow = () => mounts[mounts.length - 1]?.index;
/** The learner swipes and the list settles at `index` (one-up, LTR): the list is there now. */
async function settleAt(index: number) {
  await act(async () => {
    fireEvent(screen.getByTestId('mushaf-pager'), 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: index * width, y: 0 } } });
  });
  mounts.push({ instance: {}, index });
}

beforeAll(() => {
  const proto = FlatList.prototype as unknown as {
    componentDidMount?: () => void;
    scrollToIndex: (p: { index: number }) => void;
    scrollToOffset: (p: { offset: number }) => void;
  };
  const didMount = proto.componentDidMount;
  proto.componentDidMount = function (this: { props: { initialScrollIndex?: number } }) {
    mounts.push({ instance: this, index: this.props.initialScrollIndex ?? 0 });
    didMount?.call(this);
  };
  proto.scrollToIndex = function (this: object, p: { index: number }) {
    mounts.push({ instance: this, index: p.index });
  };
  proto.scrollToOffset = function (this: object, p: { offset: number }) {
    mounts.push({ instance: this, index: Math.round(p.offset / width) });
  };
});

beforeEach(() => {
  mounts = [];
  mockWindow = { width: 390, height: 844, scale: 3, fontScale: 1 };
  width = 390;
  (useChapters as jest.Mock).mockReturnValue({ data: [KAHF] });
  (useVersesByPage as jest.Mock).mockReturnValue({ data: [], isLoading: false, isError: false });
  useReaderSettings.setState({ script: 'indopak', tajweed: false });
});

const props = {
  chapter: 18,
  meta: KAHF,
  verses: [],
  script: 'uthmani' as const,
  fontScale: 1,
  tajweed: true,
  showBismillah: true,
  top: 100,
  bottom: 80,
  readerStyle: 'classic',
  highlightStyle: 'box',
  fadeMs: 0,
} as unknown as ComponentProps<typeof MushafPager>;

const wrap = (el: React.ReactElement) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
    {el}
  </SafeAreaProvider>
);

describe('MushafPager: the list and the reported page agree', () => {
  it('opens on the surah page (initialScrollIndex = page - 1)', async () => {
    const onPageChange = jest.fn();
    await render(wrap(<MushafPager {...props} onPageChange={onPageChange} />));
    expect(listIndexNow()).toBe(293 - 1);
    expect(onPageChange).toHaveBeenLastCalledWith(293);
  });

  it('H1/H6: when the opening place changes after mount, the list moves with the header', async () => {
    // Real trigger: ReaderScreen's `start` is a memo over useReadingMode.carried; a carried place
    // left by a previous reader screen is read on the first render and cleared only when that
    // screen unmounts, so the new MushafPager is first rendered with the stale ayah, then the right one.
    const onPageChange = jest.fn();
    const view = await render(wrap(<MushafPager {...props} initialVerse={1} onPageChange={onPageChange} />));
    expect(listIndexNow()).toBe(pageForLocation(MADANI_EDITION, 18, 1) - 1);
    const target = pageForLocation(MADANI_EDITION, 18, 75);
    await view.rerender(wrap(<MushafPager {...props} initialVerse={75} onPageChange={onPageChange} />));
    // The reader's header (onPageChange) now says ayah 75's page...
    expect(onPageChange).toHaveBeenLastCalledWith(target);
    // ...and the list must be there too.
    expect(listIndexNow()).toBe(target - 1);
  });

  it('H4: rotating to two-up after turning pages keeps the page being read', async () => {
    mockWindow = { width: 820, height: 1180, scale: 2, fontScale: 1 }; // iPad portrait
    width = 820;
    const onPageChange = jest.fn();
    const view = await render(wrap(<MushafPager {...props} onPageChange={onPageChange} />));
    expect(listIndexNow()).toBe(292);
    // Swipe forward 10 pages: settle on page 303.
    await settleAt(302);
    expect(onPageChange).toHaveBeenLastCalledWith(303);
    // Rotate to landscape: two-up spreads.
    mockWindow = { width: 1180, height: 820, scale: 2, fontScale: 1 };
    width = 1180;
    await view.rerender(wrap(<MushafPager {...props} onPageChange={onPageChange} />));
    // List shows the spread holding page 303 (spread index 151 = pages 303-304)...
    expect(listIndexNow()).toBe(151);
    // ...so the header must still say 303, not the page the surah opened on.
    expect(onPageChange).toHaveBeenLastCalledWith(303);
  });

  it('H4: rotating back after reading on returns to the page, not the opening page', async () => {
    mockWindow = { width: 820, height: 1180, scale: 2, fontScale: 1 };
    width = 820;
    const onPageChange = jest.fn();
    const view = await render(wrap(<MushafPager {...props} onPageChange={onPageChange} />));
    await settleAt(302);
    mockWindow = { width: 1180, height: 820, scale: 2, fontScale: 1 };
    width = 1180;
    await view.rerender(wrap(<MushafPager {...props} onPageChange={onPageChange} />));
    mockWindow = { width: 820, height: 1180, scale: 2, fontScale: 1 };
    width = 820;
    await view.rerender(wrap(<MushafPager {...props} onPageChange={onPageChange} />));
    expect(listIndexNow()).toBe(302);
  });

  it('toggling Tajweed (or the translation) mid-read keeps the page being read', async () => {
    const onPageChange = jest.fn();
    const view = await render(wrap(<MushafPager {...props} onPageChange={onPageChange} />));
    await settleAt(309);
    expect(onPageChange).toHaveBeenLastCalledWith(310);
    // warmNeighbours depends on tajweed, so the "report the opening page" effect runs again.
    await view.rerender(wrap(<MushafPager {...props} tajweed={false} onPageChange={onPageChange} />));
    expect(listIndexNow()).toBe(309);
    expect(onPageChange).toHaveBeenLastCalledWith(310);
  });

  it('H7: switching to IndoPak keeps the same words (list remounts at the converted page)', async () => {
    const onPageChange = jest.fn();
    const view = await render(wrap(<MushafPager {...props} onPageChange={onPageChange} />));
    await view.rerender(wrap(<MushafPager {...props} script="indopak" onPageChange={onPageChange} />));
    const reported = onPageChange.mock.calls[onPageChange.mock.calls.length - 1][0];
    expect(listIndexNow()).toBe(reported - 1);
  });

  it('imperative goToPage moves list and header together', async () => {
    const ref = createRef<MushafPagerHandle>();
    const onPageChange = jest.fn();
    await render(wrap(<MushafPager {...props} ref={ref} onPageChange={onPageChange} />));
    await act(async () => ref.current?.goToPage(400));
    expect(listIndexNow()).toBe(399);
    expect(onPageChange).toHaveBeenLastCalledWith(400);
  });
});

describe('MushafPager in an Arabic (RTL) interface', () => {
  const manager = I18nManager as { isRTL: boolean };
  afterEach(() => {
    manager.isRTL = false;
  });

  it('RTL: a settled swipe reports the page shown, not its mirror', async () => {
    // Fabric iOS reports a horizontal RTL scroll offset measured from the left edge of the content
    // (RCTScrollViewComponentView.mm:602-604), which is why VirtualizedList itself converts it
    // back (VirtualizedList.js:1802-1813). Page index n of N sits at x = (N - 1 - n) * width.
    manager.isRTL = true;
    const onPageChange = jest.fn();
    await render(wrap(<MushafPager {...props} onPageChange={onPageChange} />));
    const N = MADANI_EDITION.pageCount;
    const shown = 293; // Al-Kahf opens here; the learner swipes and settles back on it
    await act(async () => {
      fireEvent(screen.getByTestId('mushaf-pager'), 'momentumScrollEnd', {
        nativeEvent: {
          contentOffset: { x: (N - shown) * 390, y: 0 },
          contentSize: { width: N * 390, height: 700 },
          layoutMeasurement: { width: 390, height: 700 },
        },
      });
    });
    expect(onPageChange).toHaveBeenLastCalledWith(shown);
  });
});

describe('FreeroamReader (Mushaf Scroll)', () => {
  const base = {
    chapter: 18, tajweed: false, fontScale: 1, readerStyle: 'classic', highlightStyle: 'box',
    startingVerseKey: null, bottom: 80, onClose: jest.fn(), onOpenMap: jest.fn(), onSwitchLayout: jest.fn(),
  } as unknown as ComponentProps<typeof FreeroamReader>;
  const lastFlashProps = () => {
    const calls = (FlashList as unknown as jest.Mock).mock.calls;
    return calls[calls.length - 1][0] as { initialScrollIndex?: number; data: number[] };
  };

  beforeEach(() => {
    jest.useFakeTimers();
    (FlashList as unknown as jest.Mock).mockClear();
  });
  afterEach(async () => {
    screen.unmount();
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('H2: opens with initialScrollIndex on the surah page, Madani and IndoPak', async () => {
    const view = await render(wrap(<FreeroamReader {...base} script="uthmani" />));
    expect(lastFlashProps().initialScrollIndex).toBe(292);
    await view.rerender(wrap(<></>));
    (FlashList as unknown as jest.Mock).mockClear();
    await view.rerender(wrap(<FreeroamReader {...base} script="indopak" />));
    expect(lastFlashProps().initialScrollIndex).toBe(INDOPAK_16_EDITION.chapterStartPages[17] - 1);
  });

  it('H7 (Scroll motion): a script change while open remounts the list at the same words in the new print', async () => {
    const view = await render(wrap(<FreeroamReader {...base} script="uthmani" />));
    const before = lastFlashProps();
    await view.rerender(wrap(<FreeroamReader {...base} script="indopak" />));
    const after = lastFlashProps();
    const want = convertPage(MADANI_EDITION, INDOPAK_16_EDITION, 293) - 1;
    // The data is now the 548-page IndoPak print; the list must be told to stand on the same words.
    expect(after.data.length).toBe(INDOPAK_16_EDITION.pageCount);
    // FlashList reads initialScrollIndex only when it mounts (RecyclerViewManager.ts:332-339,381-390)
    // and nothing keys the list on the print, so this frozen value plus the kept offset is where it stays.
    expect(before.initialScrollIndex).toBe(292);
    expect(after.initialScrollIndex).toBe(want);
  });
});
