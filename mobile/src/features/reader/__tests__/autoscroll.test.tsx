import { act, renderHook } from '@testing-library/react-native';
import type { FlashListRef } from '@shopify/flash-list';
import { usePlayer } from '../../../audio/player';
import { useAutoScroll } from '../useAutoScroll';

jest.mock('../../../ui/a11y', () => ({ useA11y: () => ({ reduceMotion: false, reduceTransparency: false }) }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const keys = ['1:1', '1:2', '1:3'];

const scrollToIndex = jest.fn();
const fakeList = { scrollToIndex } as unknown as FlashListRef<unknown>;

async function setup() {
  scrollToIndex.mockClear();
  const hook = await renderHook(() => useAutoScroll<unknown>(1, keys, 52));
  hook.result.current.list.current = fakeList;
  return { scrollToIndex, hook };
}

beforeEach(() => {
  jest.useFakeTimers({ now: 1_000_000 });
  usePlayer.setState({ chapter: 1, verseKey: null, word: null, playing: false, loading: false });
});
afterEach(() => jest.useRealTimers());

it('scrolls the playing ayah to 30% of the list', async () => {
  const { scrollToIndex } = await setup();
  await act(async () => usePlayer.setState({ verseKey: '1:3', playing: true }));
  expect(scrollToIndex).toHaveBeenCalledWith({ index: 2, viewPosition: 0.3, viewOffset: -52, animated: true });
});

it('does not follow for 4 s after the user drags', async () => {
  const { scrollToIndex, hook } = await setup();
  await act(async () => hook.result.current.onScrollBeginDrag());
  jest.setSystemTime(1_000_000 + 3999);
  await act(async () => usePlayer.setState({ verseKey: '1:2', playing: true }));
  expect(scrollToIndex).not.toHaveBeenCalled();
  jest.setSystemTime(1_000_000 + 4001);
  await act(async () => usePlayer.setState({ verseKey: '1:3' }));
  expect(scrollToIndex).toHaveBeenCalledWith({ index: 2, viewPosition: 0.3, viewOffset: -52, animated: true });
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

it('lands the playing ayah below the header, not under it', async () => {
  const header = 52;
  const { scrollToIndex } = await setup();
  await act(async () => usePlayer.setState({ verseKey: '1:3', playing: true }));
  const { viewPosition, viewOffset } = scrollToIndex.mock.calls[0][0];
  // A tall ayah (600 of an 852 pt window) at y = 2000 in the content.
  const itemTop = 2000;
  const scrolled = flashListOffset(itemTop, 600, 852, viewPosition, viewOffset);
  const onScreen = itemTop - scrolled;
  expect(onScreen).toBeCloseTo(0.3 * (852 - 600) + header);
  expect(onScreen).toBeGreaterThanOrEqual(header);
});
