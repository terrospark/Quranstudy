/**
 * The pager on a phone held sideways: the page scrolls, larger, with the same lines and words,
 * and turning the phone never rebuilds it. The words here are placeholders, not Quran text.
 */
import type { ComponentProps, ReactNode } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { MushafPager } from '../MushafPager';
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

/** Page 304: 15 lines of six words, two ayat to a line and a half. */
const mockVerses = (page: number) => {
  const words = Array.from({ length: 90 }, (_, i) => ({ line: Math.floor(i / 6) + 1, ayah: Math.floor(i / 9) + 1, position: (i % 9) + 1 }));
  return Array.from({ length: 10 }, (_, a) => ({
    id: a + 1, verseKey: `18:${a + 1}`, verseNumber: a + 1, textUthmani: 'w', pageNumber: page, juzNumber: 15, translations: [],
    words: words.filter((w) => w.ayah === a + 1).map((w) => ({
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
  useReaderSettings.setState({ script: 'uthmani', tajweed: false });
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
  const scrolledTo = (y: number) => act(async () => {
    fireEvent(scroller(), 'scroll', { nativeEvent: { contentOffset: { x: 0, y } } });
  });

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
