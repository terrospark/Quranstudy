/**
 * The pager on a phone held sideways: the page scrolls, larger, with the same lines and words,
 * and turning the phone never rebuilds it. The words here are placeholders, not Quran text.
 */
import type { ComponentProps, ReactNode } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { MushafPager } from '../MushafPager';
import { usePlayer } from '../../../audio/player';
import { useAyahSelection } from '../ayahSelection';
import { useReaderSettings } from '../readerSettings';

const mockUpright = { width: 393, height: 852, scale: 3, fontScale: 1 };
const mockSideways = { width: 852, height: 393, scale: 3, fontScale: 1 };
const mockTablet = { width: 1180, height: 820, scale: 2, fontScale: 1 };
let mockWindow = { ...mockUpright };
let mockReduceMotion = false;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockWindow }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), replace: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn(), warn: jest.fn() } }));
jest.mock('../../../ui/a11y', () => ({
  useA11y: () => ({ reduceMotion: mockReduceMotion, reduceTransparency: false }),
  useGlassOn: () => true,
  useIsActive: () => true,
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../qcfFont', () => ({
  ...jest.requireActual('../qcfFont'),
  useQcfPageFont: (page: number) => `qcf-${page}`,
  useHoldForQcfFont: () => false,
  prefetchQcfFonts: jest.fn(),
}));

/** Ayat 11 to 20 stand in for page 304's: 15 lines of six words, two ayat to a line and a half. */
const mockVerses = (page: number) => {
  const words = Array.from({ length: 90 }, (_, i) => ({ line: Math.floor(i / 6) + 1, ayah: Math.floor(i / 9) + 11, position: (i % 9) + 1 }));
  return Array.from({ length: 10 }, (_, a) => ({
    id: a + 11, verseKey: `18:${a + 11}`, verseNumber: a + 11, textUthmani: 'w', pageNumber: page, juzNumber: 15, translations: [],
    words: words.filter((w) => w.ayah === a + 11).map((w) => ({
      position: w.position, charType: w.position === 9 ? 'end' : 'word', textUthmani: `w${w.position}`, textImlaei: 'w', textIndopak: 'w', codeV2: 'g', v2Page: page,
      translation: { text: 'gloss' }, transliteration: { text: 'w' }, audioUrl: null, location: `18:${w.ayah}:${w.position}`, lineNumber: w.line, pageNumber: page,
    })),
  }));
};
jest.mock('../../../api/queries', () => {
  const data = new Map<number, unknown>();
  return {
    useChapters: () => ({ data: [{ id: 18, nameSimple: 'Al-Kahf', nameArabic: '', translatedName: '', versesCount: 110, revelationPlace: 'makkah', firstPage: 293, bismillahPre: true }] }),
    useVersesByPage: (page: number) => {
      if (!data.has(page)) data.set(page, mockVerses(page));
      return { data: data.get(page), isLoading: false, error: null, refetch: jest.fn() };
    },
    prefetchAdjacentPages: jest.fn(),
    versesByPageQuery: (page: number) => ({ queryKey: ['page', page] }),
  };
});

// Every move of the page under test.
let moves: { y: number; animated: boolean }[] = [];
beforeAll(() => {
  (ScrollView.prototype as unknown as { scrollTo: unknown }).scrollTo = function (this: { props: { testID?: string } }, to: { y: number; animated: boolean }) {
    if (this.props.testID === `mushaf-page-scroll-${PAGE}`) moves.push({ y: to.y, animated: to.animated });
  };
});

const wrap = (node: ReactNode, inset: { top: number; side: number; bottom: number }) => (
  <SafeAreaProvider
    initialMetrics={{ frame: { x: 0, y: 0, width: mockWindow.width, height: mockWindow.height }, insets: { top: inset.top, bottom: inset.bottom, left: inset.side, right: inset.side } }}
  >
    {node}
  </SafeAreaProvider>
);
const PAGE = 304;
const uprightProps = { top: 171, bottom: 38, safeTop: 59, safeBottom: 34, chromeHidden: false };
const sidewaysProps = { top: 60, bottom: 117, safeTop: 0, safeBottom: 21, chromeHidden: false };
const pager = (p: typeof uprightProps) =>
  <MushafPager {...({ 
    chapter: 18, verses: [], script: 'uthmani', fontScale: 1, tajweed: false, showBismillah: true, initialPage: PAGE,
    readerStyle: 'classic', highlightStyle: 'box', fadeMs: 0, onPageChange: jest.fn(), ...p,
  } as unknown as ComponentProps<typeof MushafPager>)} />;
const up = (over = {}) => wrap(pager({ ...uprightProps, ...over }), { top: 59, side: 0, bottom: 34 });
const side = (over = {}) => wrap(pager({ ...sidewaysProps, ...over }), { top: 0, side: 59, bottom: 21 });

const scroller = () => screen.getByTestId(`mushaf-page-scroll-${PAGE}`, { includeHiddenElements: true });
const pageOf = () => within(screen.getByTestId(`mushaf-page-${PAGE}`, { includeHiddenElements: true }));
const lines = () => pageOf().getAllByTestId(new RegExp(`^line-${PAGE}:`), { includeHiddenElements: true });
/** The line keys, and every string drawn on each, in order. */
type Node = { props?: { testID?: string }; children?: (Node | string)[] | null };
const strings = (n: Node | string): string[] => (typeof n === 'string' ? [n] : (n.children ?? []).flatMap(strings));
const printed = () => lines().map((l) => [l.props.testID, strings(l as unknown as Node)]);
const lineHeight = () => StyleSheet.flatten(lines()[0]!.props.style).minHeight as number;

beforeEach(() => {
  mockWindow = { ...mockUpright };
  mockReduceMotion = false;
  moves = [];
  useReaderSettings.setState({ script: 'uthmani', tajweed: false, followRecitation: true, reciterSource: 'mp3quran' });
  useAyahSelection.setState({ verseKey: null });
  usePlayer.setState({ chapter: null, verseKey: null, word: null, playing: false, phase: 'recitation' });
});

it('scrolls sideways only, with the same lines and words, much larger', async () => {
  const view = await render(up());
  expect(scroller().props.scrollEnabled).toBe(false);
  const before = { printed: printed(), height: lineHeight() };
  expect(before.printed).toHaveLength(15);

  mockWindow = { ...mockSideways };
  await view.rerender(side());
  expect(scroller().props.scrollEnabled).toBe(true);
  expect(printed()).toEqual(before.printed);
  expect(lineHeight()).toBeCloseTo(36 * 1.68, 1);
  expect(lineHeight()).toBeGreaterThan(before.height);

  mockWindow = { ...mockUpright };
  await view.rerender(up());
  expect(scroller().props.scrollEnabled).toBe(false);
  expect(printed()).toEqual(before.printed);
  expect(lineHeight()).toBe(before.height);
});

it('turning the phone keeps the same page mounted', async () => {
  const view = await render(up());
  const was = scroller();
  mockWindow = { ...mockSideways };
  await view.rerender(side());
  expect(scroller()).toBe(was);
});

it('five lines are in view with the controls hidden, three with them shown', async () => {
  mockWindow = { ...mockSideways };
  await render(side());
  const { paddingTop, paddingBottom } = StyleSheet.flatten(scroller().props.contentContainerStyle);
  expect([paddingTop, paddingBottom]).toEqual([60, 117]);
  const aboveFirstLine = 26 + 16; // running head and frame, then room for the tall marks
  expect((393 - 21 - aboveFirstLine) / lineHeight()).toBeGreaterThanOrEqual(5);
  expect((393 - paddingBottom - paddingTop) / lineHeight()).toBeGreaterThanOrEqual(3);
});

it('a tablet held sideways still shows two still pages', async () => {
  mockWindow = { ...mockTablet };
  await render(wrap(pager({ ...uprightProps, top: 140 }), { top: 24, side: 0, bottom: 20 }));
  expect(scroller().props.scrollEnabled).toBe(false);
  expect(screen.getByTestId('mushaf-page-303', { includeHiddenElements: true })).toBeTruthy();
});

describe('when the controls hide', () => {
  const start = async () => {
    mockWindow = { ...mockSideways };
    const view = await render(side());
    moves = [];
    return view;
  };
  const scrolledTo = (y: number) => fireEvent(scroller(), 'scroll', { nativeEvent: { contentOffset: { x: 0, y } } });

  it('the page moves up to the safe edge and is not laid out again', async () => {
    const view = await start();
    const box = () => [StyleSheet.flatten(scroller().props.contentContainerStyle), lineHeight()];
    const before = box();
    await view.rerender(side({ chromeHidden: true }));
    expect(moves).toEqual([{ y: 60, animated: true }]);
    expect(box()).toEqual(before);
    await view.rerender(side());
    expect(moves.at(-1)).toEqual({ y: 0, animated: true });
  });

  it('it moves at once under reduced motion', async () => {
    mockReduceMotion = true;
    const view = await start();
    await view.rerender(side({ chromeHidden: true }));
    expect(moves).toEqual([{ y: 60, animated: false }]);
  });

  it('a page read further down stays where it is', async () => {
    const view = await start();
    await scrolledTo(300);
    await view.rerender(side({ chromeHidden: true }));
    expect(moves).toEqual([]);
  });
});

it('upright again, the page is back at its top', async () => {
  mockWindow = { ...mockSideways };
  const view = await render(side());
  moves = [];
  mockWindow = { ...mockUpright };
  await view.rerender(up());
  expect(moves).toEqual([{ y: 0, animated: false }]);
});

describe('the line the page shows', () => {
  // Ayah 10 + n starts on line index floor(9(n - 1) / 6). Lines are 60.48 high from 42 down the page,
  // and one brought to the top is read 16 under the header's room.
  const LINE = 36 * 1.68;
  const shownAt = (line: number) => expect.closeTo(60 + 42 + line * LINE - (60 + 16), 1);
  const hiddenAt = (line: number) => expect.closeTo(60 + 42 + line * LINE - 42, 1);
  const say = (verseKey: string, word: number | null = null) =>
    act(async () => usePlayer.setState({ chapter: 18, verseKey, word, playing: true, phase: 'recitation' }));
  const select = (verseKey: string | null) => act(async () => useAyahSelection.setState({ verseKey }));
  const drag = async (y: number) => {
    await fireEvent(scroller(), 'scrollBeginDrag', { nativeEvent: { contentOffset: { x: 0, y } } });
    await fireEvent(scroller(), 'scroll', { nativeEvent: { contentOffset: { x: 0, y } } });
  };
  const turn = async (view: Awaited<ReturnType<typeof render>>, over = {}) => {
    moves = [];
    mockWindow = { ...mockSideways };
    await view.rerender(side(over));
  };
  afterEach(() => jest.restoreAllMocks());

  it('turned sideways: the selected ayah, before the recited and the opening one', async () => {
    const view = await render(up({ initialVerse: 19 }));
    await say('18:17', 1);
    await select('18:15');
    await turn(view, { initialVerse: 19 });
    expect(moves).toEqual([{ y: shownAt(6), animated: false }]);
  });

  it('then the line being recited, at the word said', async () => {
    const view = await render(up({ initialVerse: 19 }));
    await say('18:15', 9);
    await turn(view, { initialVerse: 19 });
    expect(moves).toEqual([{ y: shownAt(7), animated: false }]);
  });

  it('then the ayah the reader was opened at, even once the screen has dropped it', async () => {
    const view = await render(up({ initialVerse: 19 }));
    await turn(view);
    expect(moves).toEqual([{ y: shownAt(12), animated: false }]);
  });

  it('else the top of the page; and a line in view from there does not hide the page head', async () => {
    const view = await render(up());
    await turn(view);
    expect(moves).toEqual([{ y: 0, animated: false }]);
    await view.unmount();
    moves = [];
    await render(side({ initialVerse: 12 }));
    expect(moves).toEqual([{ y: 0, animated: false }]);
  });

  it('is placed for the hidden controls when they are away', async () => {
    const view = await render(up({ initialVerse: 19 }));
    await turn(view, { chromeHidden: true });
    expect(moves).toEqual([{ y: hiddenAt(12), animated: false }]);
  });

  it('is asked for again when the words change the height of the page, never past its foot', async () => {
    const view = await render(up({ initialVerse: 19 }));
    await turn(view);
    await fireEvent(scroller(), 'contentSizeChange', 852, 1000);
    expect(moves.at(-1)).toEqual({ y: 1000 - 393, animated: false });
  });

  describe('while the recitation plays', () => {
    const start = async (over = {}) => {
      mockWindow = { ...mockSideways };
      const view = await render(side(over));
      await say('18:11', 1);
      moves = [];
      return view;
    };

    it('moves only when the line said leaves the view', async () => {
      await start();
      await say('18:11', 7); // the second line, in view
      expect(moves).toEqual([]);
      await say('18:15', 1);
      expect(moves).toEqual([{ y: shownAt(6), animated: true }]);
      await say('18:15', 9); // the next line is in view under it
      expect(moves).toHaveLength(1);
    });

    it('goes at once under reduced motion', async () => {
      mockReduceMotion = true;
      await start();
      await say('18:15', 1);
      expect(moves).toEqual([{ y: shownAt(6), animated: false }]);
    });

    it('leaves the page to a Learner who has just dragged it, then comes back', async () => {
      const clock = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
      await start();
      await drag(0);
      await say('18:15', 1);
      expect(moves).toEqual([]);
      clock.mockReturnValue(1_000_000 + 4_001);
      await say('18:15', 9);
      expect(moves).toEqual([{ y: shownAt(7), animated: true }]);
    });

    it('its own scroll ending is not taken for a drag', async () => {
      await start();
      await say('18:15', 1);
      await fireEvent(scroller(), 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: 0, y: 389 } } });
      await say('18:19', 1);
      expect(moves.at(-1)).toEqual({ y: shownAt(12), animated: true });
    });

    it('stays when following is off, and when the word said is on another page', async () => {
      await start();
      await say('18:15', 40);
      expect(moves).toEqual([]);
      await act(async () => useReaderSettings.setState({ followRecitation: false }));
      await say('18:19', 1);
      expect(moves).toEqual([]);
    });

    it('upright nothing scrolls', async () => {
      await render(up());
      moves = [];
      await say('18:19', 1);
      expect(moves).toEqual([]);
    });
  });

  it('an ayah chosen out of view is brought in; one already partly in view does not move the page', async () => {
    mockWindow = { ...mockSideways };
    await render(side());
    moves = [];
    await select('18:12'); // starts on the second line, in view
    expect(moves).toEqual([]);
    await select('18:18');
    expect(moves).toEqual([{ y: shownAt(10), animated: true }]);
  });
});
