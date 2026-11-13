import { act, renderHook } from '@testing-library/react-native';
import type { FlashListRef } from '@shopify/flash-list';
import { usePlayer } from '../../../audio/player';
import { reportRow } from '../follow';
import { useAutoScroll } from '../useAutoScroll';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 852, scale: 3, fontScale: 1 }),
}));
jest.mock('../../../ui/a11y', () => ({ useA11y: () => ({ reduceMotion: false, reduceTransparency: false }) }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const keys = ['1:1', '1:2', '1:3'];

const scrollToIndex = jest.fn();
const scrollToOffset = jest.fn();
const fakeList = { scrollToIndex, scrollToOffset } as unknown as FlashListRef<unknown>;
// Header 52 pt, bottom controls 100 pt, window 852: the text band is 52..752 (700 pt).
// A followed row goes 15% down it (105 pt); an ayah starts 12 pt higher, so its first row lands there.
const AYAH_AT = 52 + 105 - 12;
const scrollEvent = (y: number) => ({ nativeEvent: { contentOffset: { x: 0, y } } }) as never;

async function setup() {
  scrollToIndex.mockClear();
  scrollToOffset.mockClear();
  const hook = await renderHook(() => useAutoScroll<unknown>(1, keys, 52, 100));
  hook.result.current.list.current = fakeList;
  return { scrollToIndex, hook };
}

beforeEach(() => {
  jest.useFakeTimers({ now: 1_000_000 });
  usePlayer.setState({ chapter: 1, verseKey: null, word: null, playing: false, loading: false });
});
afterEach(() => jest.useRealTimers());

it('starts the playing ayah on the reading line, 15% down the band', async () => {
  const { scrollToIndex } = await setup();
  await act(async () => usePlayer.setState({ verseKey: '1:3', playing: true }));
  expect(scrollToIndex).toHaveBeenCalledWith({ index: 2, viewPosition: 0, viewOffset: -AYAH_AT, animated: true });
});

it('does not follow for 4 s after the user drags', async () => {
  const { scrollToIndex, hook } = await setup();
  await act(async () => hook.result.current.onScrollBeginDrag());
  jest.setSystemTime(1_000_000 + 3999);
  await act(async () => usePlayer.setState({ verseKey: '1:2', playing: true }));
  expect(scrollToIndex).not.toHaveBeenCalled();
  jest.setSystemTime(1_000_000 + 4001);
  await act(async () => usePlayer.setState({ verseKey: '1:3' }));
  expect(scrollToIndex).toHaveBeenCalledWith({ index: 2, viewPosition: 0, viewOffset: -AYAH_AT, animated: true });
});

it('ignores another chapter playing', async () => {
  const { scrollToIndex } = await setup();
  await act(async () => usePlayer.setState({ chapter: 2, verseKey: '2:2', playing: true }));
  expect(scrollToIndex).not.toHaveBeenCalled();
});

/**
 * Where FlashList 2.x scrolls for scrollToIndex (useRecyclerViewController.getFinalOffset):
 * `itemTop - (window - itemHeight) * viewPosition + viewOffset`. FlatList subtracted viewOffset.
 */
function flashListOffset(itemTop: number, itemHeight: number, windowHeight: number, viewPosition: number, viewOffset: number) {
  return itemTop - (windowHeight - itemHeight) * viewPosition + viewOffset;
}

it('the installed FlashList adds viewOffset (the sign the offsets here rely on)', () => {
  // The app has no Node types; fs and require.resolve are only needed here.
  const { readFileSync } = jest.requireActual<{ readFileSync: (path: string, enc: string) => string }>('fs');
  const resolve = (require as unknown as { resolve: (id: string) => string }).resolve;
  const src = readFileSync(resolve('@shopify/flash-list/dist/recyclerview/hooks/useRecyclerViewController.js'), 'utf8');
  expect(src).toMatch(/finalOffset \+= viewOffset;/);
  // The initial scroll adds initialScrollIndexParams.viewOffset to the item's top the same way.
  expect(src).toMatch(/getLayout\(initialScrollIndex\)\.y \+\s*additionalOffset/);
});

it('lands the playing ayah below the header whatever its height (a tall one used to start above it)', async () => {
  const { scrollToIndex } = await setup();
  await act(async () => usePlayer.setState({ verseKey: '1:3', playing: true }));
  const { viewPosition, viewOffset } = scrollToIndex.mock.calls[0][0];
  for (const itemHeight of [80, 600, 1400]) {
    const itemTop = 2000;
    const onScreen = itemTop - flashListOffset(itemTop, itemHeight, 852, viewPosition, viewOffset);
    expect(onScreen).toBeCloseTo(AYAH_AT);
    expect(onScreen).toBeGreaterThanOrEqual(52);
  }
});

describe('following the recited word inside an ayah', () => {
  it('scrolls a row that has travelled past 60% of the band back up to the reading line', async () => {
    const { hook } = await setup();
    await act(async () => hook.result.current.onScroll(scrollEvent(1000)));
    // Comfort line: 52 + 420 = 472. This row's bottom is at 690.
    await act(async () => reportRow({ y: 600, height: 90 }));
    expect(scrollToOffset).toHaveBeenCalledWith({ offset: 1000 + (600 - 157), animated: true });
  });

  it('leaves the text still while the row is comfortable', async () => {
    const { hook } = await setup();
    await act(async () => hook.result.current.onScroll(scrollEvent(1000)));
    await act(async () => reportRow({ y: 200, height: 90 }));
    expect(scrollToOffset).not.toHaveBeenCalled();
  });

  it('does not follow for 4 s after the user drags', async () => {
    const { hook } = await setup();
    await act(async () => hook.result.current.onScrollBeginDrag());
    await act(async () => reportRow({ y: 600, height: 90 }));
    expect(scrollToOffset).not.toHaveBeenCalled();
    jest.setSystemTime(1_000_000 + 4001);
    await act(async () => reportRow({ y: 600, height: 90 }));
    expect(scrollToOffset).toHaveBeenCalled();
  });

  it('never scrolls above the top of the surah, and stops when the reader closes', async () => {
    const { hook } = await setup();
    await act(async () => hook.result.current.onScroll(scrollEvent(20)));
    // A row hidden above the header, near the top of the surah.
    await act(async () => reportRow({ y: 30, height: 90 }));
    expect(scrollToOffset).toHaveBeenCalledWith({ offset: 0, animated: true });
    scrollToOffset.mockClear();
    await hook.unmount();
    reportRow({ y: 600, height: 90 });
    expect(scrollToOffset).not.toHaveBeenCalled();
  });
});
