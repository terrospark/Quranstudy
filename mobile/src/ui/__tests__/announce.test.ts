import { renderHook } from '@testing-library/react-native';
import { AccessibilityInfo, Platform } from 'react-native';
import { useAnnounce } from '../a11y';

const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
const os = Platform.OS;
beforeEach(() => say.mockClear());
afterEach(() => {
  Platform.OS = os;
});

const start = (text: string | null, turn = 0) =>
  renderHook(({ text: t, turn: n }: { text: string | null; turn: number }) => useAnnounce(t, n), { initialProps: { text, turn } });

it('says a line that appears, once, and nothing that was there on arrival', async () => {
  Platform.OS = 'ios';
  const { rerender } = await start('there already');
  expect(say).not.toHaveBeenCalled();
  await rerender({ text: 'Right', turn: 0 });
  await rerender({ text: 'Right', turn: 0 });
  await rerender({ text: ' ', turn: 0 });
  expect(say.mock.calls).toEqual([['Right']]);
});

it('says the same line again on another turn', async () => {
  Platform.OS = 'ios';
  const { rerender } = await start(null);
  await rerender({ text: 'Not that one', turn: 1 });
  await rerender({ text: 'Not that one', turn: 2 });
  expect(say).toHaveBeenCalledTimes(2);
});

it('leaves Android to its live regions', async () => {
  Platform.OS = 'android';
  const { rerender } = await start(null);
  await rerender({ text: 'Right', turn: 0 });
  expect(say).not.toHaveBeenCalled();
});
