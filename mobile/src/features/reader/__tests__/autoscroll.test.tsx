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
  expect(scrollToIndex).toHaveBeenCalledWith({ index: 2, viewPosition: 0.3, viewOffset: 52, animated: true });
});

it('does not follow for 4 s after the user drags', async () => {
  const { scrollToIndex, hook } = await setup();
  await act(async () => hook.result.current.onScrollBeginDrag());
  jest.setSystemTime(1_000_000 + 3999);
  await act(async () => usePlayer.setState({ verseKey: '1:2', playing: true }));
  expect(scrollToIndex).not.toHaveBeenCalled();
  jest.setSystemTime(1_000_000 + 4001);
  await act(async () => usePlayer.setState({ verseKey: '1:3' }));
  expect(scrollToIndex).toHaveBeenCalledWith({ index: 2, viewPosition: 0.3, viewOffset: 52, animated: true });
});

it('ignores another chapter playing', async () => {
  const { scrollToIndex } = await setup();
  await act(async () => usePlayer.setState({ chapter: 2, verseKey: '2:2', playing: true }));
  expect(scrollToIndex).not.toHaveBeenCalled();
});
