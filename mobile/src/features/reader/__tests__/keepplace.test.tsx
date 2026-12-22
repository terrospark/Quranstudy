import { act, renderHook } from '@testing-library/react-native';
import type { FlashListRef } from '@shopify/flash-list';
import { useKeepPlace } from '../useKeepPlace';

const keys = Array.from({ length: 50 }, (_, i) => `2:${i + 1}`);
/** The strip above the first ayah. */
const FIRST_ITEM = 250;
const TOP = 104;

/** A list whose ayat are 200 pt tall upright and 100 pt sideways. It settles when told to. */
function fakeList() {
  const state = { ayah: 200, settle: () => {} };
  const scrollToIndex = jest.fn(() => new Promise<void>((resolve) => { state.settle = resolve; }));
  const list = {
    scrollToIndex,
    getFirstItemOffset: () => FIRST_ITEM,
    getLayout: (i: number) => ({ x: 0, y: i * state.ayah, width: 390, height: state.ayah }),
  } as unknown as FlashListRef<unknown>;
  return { state, scrollToIndex, list };
}

const at = (y: number, width: number) =>
  ({ nativeEvent: { contentOffset: { x: 0, y }, layoutMeasurement: { width, height: 800 } } }) as never;

const props = { width: 393, top: TOP, openedAt: null as string | null, active: true, onMove: undefined as (() => void) | undefined };

async function setup(over: Partial<typeof props> = {}) {
  const fake = fakeList();
  const list = { current: fake.list };
  const hook = await renderHook((p: typeof props) => useKeepPlace<unknown>({ listRef: list, keys, ...p }), {
    initialProps: { ...props, ...over },
  });
  const scroll = (y: number, width: number) => act(async () => hook.result.current(at(y, width)));
  const turn = async (width: number) => {
    fake.state.ayah = width > 600 ? 100 : 200;
    await hook.rerender({ ...props, ...over, width });
  };
  const settle = () => act(async () => fake.state.settle());
  return { ...fake, hook, scroll, turn, settle };
}

/** The offset that puts an ayah's top just below the header. */
const offsetOf = (index: number, ayah: number) => FIRST_ITEM + index * ayah - TOP;

it('puts the ayah that was at the top back there, without animation, when the width changes', async () => {
  const { scroll, turn, scrollToIndex } = await setup();
  await scroll(offsetOf(20, 200) + 30, 393);
  await turn(852);
  expect(scrollToIndex).toHaveBeenCalledTimes(1);
  expect(scrollToIndex).toHaveBeenCalledWith({ index: 20, viewPosition: 0, viewOffset: -TOP, animated: false });
});

it('does not count an ayah that is behind the header', async () => {
  const { scroll, turn, scrollToIndex } = await setup();
  // Ayah index 19 still shows 10 pt under the header: the reader is on the next one.
  await scroll(offsetOf(20, 200) - 10, 393);
  await turn(852);
  expect(scrollToIndex).toHaveBeenCalledWith(expect.objectContaining({ index: 20 }));
});

it('stays on the same ayah turn after turn', async () => {
  const { scroll, turn, settle, scrollToIndex } = await setup();
  await scroll(offsetOf(20, 200), 393);
  for (const [width, ayah] of [[852, 100], [393, 200], [852, 100], [393, 200]]) {
    await turn(width);
    await settle();
    await scroll(offsetOf(20, ayah), width);
  }
  expect((scrollToIndex.mock.calls as unknown as [{ index: number }][]).map(([p]) => p.index)).toEqual([20, 20, 20, 20]);
});

it('ignores what the list reports from the new layout before it has been moved', async () => {
  const { scroll, turn, settle, scrollToIndex } = await setup();
  await scroll(offsetOf(20, 200), 393);
  // The list reports its new width before this hook hears of it…
  await scroll(500, 852);
  await turn(852);
  expect(scrollToIndex).toHaveBeenLastCalledWith(expect.objectContaining({ index: 20 }));
  // …and again while it is on its way.
  await scroll(500, 852);
  await turn(393);
  expect(scrollToIndex).toHaveBeenLastCalledWith(expect.objectContaining({ index: 20 }));
  await settle();
});

it('leaves the top of the surah alone', async () => {
  const { scroll, turn, scrollToIndex } = await setup();
  await turn(852);
  await turn(393);
  await scroll(900, 393);
  await scroll(0, 393);
  await turn(852);
  expect(scrollToIndex).not.toHaveBeenCalled();
});

it('keeps a resumed ayah that has not been scrolled yet', async () => {
  const { turn, scrollToIndex } = await setup({ openedAt: '2:31' });
  await turn(852);
  expect(scrollToIndex).toHaveBeenCalledWith(expect.objectContaining({ index: 30 }));
});

it('does nothing while another surface is showing, and forgets the place it had', async () => {
  const { scroll, hook, state, scrollToIndex } = await setup();
  await scroll(offsetOf(20, 200), 393);
  await hook.rerender({ ...props, active: false });
  await hook.rerender({ ...props, active: false, width: 852 });
  state.ayah = 100;
  await hook.rerender({ ...props, active: true, width: 852 });
  await hook.rerender({ ...props, active: true, width: 393 });
  expect(scrollToIndex).not.toHaveBeenCalled();
});

it('tells Auto Scroll before it moves the list', async () => {
  const onMove = jest.fn();
  const { scroll, turn, scrollToIndex } = await setup({ onMove });
  await scroll(offsetOf(20, 200), 393);
  expect(onMove).not.toHaveBeenCalled();
  await turn(852);
  expect(onMove).toHaveBeenCalledTimes(1);
  expect(onMove.mock.invocationCallOrder[0]).toBeLessThan(scrollToIndex.mock.invocationCallOrder[0]);
});
