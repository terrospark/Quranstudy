/**
 * "The Mushaf keeps opening random surahs": edge cases around a carried place cleared late and a
 * recitation of another surah (in front and with the phone locked).
 */
import { queryClient } from '../../../api/queryClient';
import { usePlayer } from '../../../audio/player';
import { markReaderMounted, useReaderPosition } from '../../../state/readerPosition';
import { startingPlace } from '../ReadingModeSwitch';
import type { ComponentProps } from 'react';
import { AppState, FlatList, Platform } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useChapters, useVersesByPage } from '../../../api/queries';
import type { Chapter } from '../../../api/types';
import { MushafPager } from '../MushafPager';
import { pageForLocation, MADANI_EDITION } from '../mushafEditions';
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

afterEach(() => {
  queryClient.clear();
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


describe('Mushaf edge cases', () => {
  it('a carried place cleared after the learner read on does not move the Mushaf back to the opening page', async () => {
    // Reader /reader/18 (no verse). Learner switched Mushaf -> Study -> Mushaf: carried = {18, 40},
    // so start.verse = 40 (ReadingModeSwitch.tsx:78). Then the learner swipes on, taps the NowPlaying pill
    // (NowPlaying.tsx:114 pushes /reader/2 on top), comes back: reader 2 unmounts and clears the carried
    // place (ReaderScreen.tsx:163 -> ReadingModeSwitch.tsx:65), so start.verse becomes undefined again.
    expect(startingPlace({ chapter: 18, verse: 40 }, 18, undefined, undefined).verse).toBe(40);
    expect(startingPlace(null, 18, undefined, undefined).verse).toBeUndefined();
    const onPageChange = jest.fn();
    const view = await render(wrap(<MushafPager {...props} initialVerse={40} onPageChange={onPageChange} />));
    const page40 = pageForLocation(MADANI_EDITION, 18, 40);
    expect(listIndexNow()).toBe(page40 - 1);
    await settleAt(301); // reading page 302
    expect(onPageChange).toHaveBeenLastCalledWith(302);
    await view.rerender(wrap(<MushafPager {...props} initialVerse={undefined} onPageChange={onPageChange} />));
    // Expected: still on page 302 where the learner was reading.
    expect(listIndexNow()).toBe(301);
    expect(onPageChange).toHaveBeenLastCalledWith(302);
  });

  it('reading Al-Kahf, a recitation started elsewhere in Maryam does not turn the page', async () => {
    const { useReaderSettings: rs } = jest.requireActual('../readerSettings');
    rs.setState({ followRecitation: true, reciterSource: 'mp3quran' });
    await render(wrap(<MushafPager {...props} />));
    await settleAt(303); // page 304, last page of Al-Kahf
    queryClient.setQueryData(['page', 305], [{ verseKey: '19:1', verseNumber: 1, pageNumber: 305 }]);
    await act(async () => usePlayer.setState({ chapter: 19, verseKey: '19:1', playing: true }));
    await act(async () => usePlayer.setState({ chapter: 19, verseKey: '19:2', playing: true }));
    expect(listIndexNow()).toBe(303);
    usePlayer.setState({ chapter: null, verseKey: null, playing: false });
  });

  it.each([
    ['phone', { width: 390, height: 844 }, { width: 844, height: 390 }, 304],
    ['small phone', { width: 320, height: 568 }, { width: 568, height: 320 }, 304],
    ['tablet, to two pages', { width: 820, height: 1180 }, { width: 1180, height: 820 }, 152],
  ])('%s: rotating after the recitation turned the page keeps the new page', async (_name, upright, sideways, item) => {
    const { useReaderSettings: rs } = jest.requireActual('../readerSettings');
    rs.setState({ followRecitation: true, reciterSource: 'mp3quran' });
    mockWindow = { ...mockWindow, ...upright };
    width = upright.width;
    const onPageChange = jest.fn();
    const view = await render(wrap(<MushafPager {...props} onPageChange={onPageChange} />));
    await settleAt(303); // page 304
    queryClient.setQueryData(['page', 305], [{ verseKey: '18:200', verseNumber: 200, pageNumber: 305 }]);
    // The recitation turns the page. A scroll made by the app need not report a momentum end.
    await act(async () => usePlayer.setState({ chapter: 18, verseKey: '18:200', playing: true }));
    expect(listIndexNow()).toBe(304);
    await act(async () => usePlayer.setState({ playing: false }));
    mounts = [];
    mockWindow = { ...mockWindow, ...sideways };
    width = sideways.width;
    await view.rerender(wrap(<MushafPager {...props} onPageChange={onPageChange} />));
    // Never by way of the old page.
    expect([...new Set(mounts.map((m) => m.index))]).toEqual([item]);
    expect(onPageChange).toHaveBeenLastCalledWith(305);
    usePlayer.setState({ chapter: null, verseKey: null, playing: false });
  });

  describe('in a browser, which snaps to the first page after a turn', () => {
    const os = Platform.OS;
    beforeEach(() => {
      Platform.OS = 'web' as typeof Platform.OS;
      jest.useFakeTimers();
    });
    afterEach(() => {
      jest.useRealTimers();
      Platform.OS = os;
    });
    const turn = async () => {
      const view = await render(wrap(<MushafPager {...props} />));
      await settleAt(303);
      mockWindow = { ...mockWindow, width: 844, height: 390 };
      width = 844;
      await view.rerender(wrap(<MushafPager {...props} />));
      mounts.push({ instance: {}, index: 0 }); // the browser's snap
    };

    it('puts the page back', async () => {
      await turn();
      await act(async () => jest.advanceTimersByTime(600));
      expect(listIndexNow()).toBe(303);
    });

    it('leaves a page the learner has since swiped to', async () => {
      await turn();
      await settleAt(305);
      await act(async () => jest.advanceTimersByTime(600));
      expect(listIndexNow()).toBe(305);
    });
  });

  it('phone locked while reading Al-Kahf and listening to Al-Baqarah: Continue stays on Al-Kahf', async () => {
    (AppState as unknown as { currentState: string }).currentState = 'background';
    useReaderPosition.setState({ lastReaderPath: '/reader/18?verse=40' });
    const unmount = markReaderMounted(18);
    await act(async () => usePlayer.setState({ chapter: 2, verseKey: '2:255', playing: true }));
    const got = useReaderPosition.getState().lastReaderPath;
    unmount();
    (AppState as unknown as { currentState: string }).currentState = 'active';
    usePlayer.setState({ chapter: null, verseKey: null, playing: false });
    expect(got).toBe('/reader/18?verse=40');
  });
});
