import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { PENDING_RETRY_MS, usePendingPortion } from '../usePendingPortion';
import { dayChoiceFor } from '../dayChoice';
import { usePortionChoice } from '../portionChoice';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

let mockLearner: string | null = 'L1';
let mockCurrent: { isSuccess: boolean; data?: { settings: unknown } } = { isSuccess: true, data: { settings: null } };
const mockMutate = jest.fn();
jest.mock('../../../api/queries', () => ({
  useActiveLearnerId: () => mockLearner,
  useDailyPortion: () => mockCurrent,
}));
let mockChild = false;
jest.mock('../../../state/childDevice', () => ({ useIsChildDevice: () => mockChild }));
jest.mock('../../../api/family', () => ({ useSetDailyPortion: () => ({ mutate: mockMutate, isPending: false }) }));

beforeEach(() => {
  mockChild = false;
  mockLearner = 'L1';
  mockCurrent = { isSuccess: true, data: { settings: null } };
  mockMutate.mockReset();
  usePortionChoice.setState({ pending: null });
});

it('existing settings win over the pending day', async () => {
  mockCurrent = { isSuccess: true, data: { settings: { unit: 'pages', amount: 2 } } };
  usePortionChoice.setState({ pending: dayChoiceFor('memorize', true) });
  await renderHook(() => usePendingPortion());
  expect(mockMutate).not.toHaveBeenCalled();
  expect(usePortionChoice.getState().pending).toBeNull();
});

it('saves the pending day with its ways, memorize amount and adhkar, once', async () => {
  usePortionChoice.setState({ pending: dayChoiceFor('both', true) });
  const { rerender } = await renderHook(() => usePendingPortion());
  await rerender({});
  expect(mockMutate).toHaveBeenCalledTimes(1);
  expect(mockMutate).toHaveBeenCalledWith(
    expect.objectContaining({
      unit: 'pages', amount: 1, ways: 'either', memorizeUnit: 'ayahs', memorizeAmount: 3, includeAdhkar: true, reminderTime: null,
    }),
    expect.objectContaining({ onSuccess: expect.any(Function) }),
  );
  // The pending day is cleared only when the save worked.
  expect(usePortionChoice.getState().pending).not.toBeNull();
  mockMutate.mock.calls[0][1].onSuccess();
  expect(usePortionChoice.getState().pending).toBeNull();
});

it('waits while there is no learner or the portion has not loaded', async () => {
  usePortionChoice.setState({ pending: dayChoiceFor('read', false) });
  mockLearner = null;
  await renderHook(() => usePendingPortion());
  expect(mockMutate).not.toHaveBeenCalled();
  mockLearner = 'L1';
  mockCurrent = { isSuccess: false };
  await renderHook(() => usePendingPortion());
  expect(mockMutate).not.toHaveBeenCalled();
  expect(usePortionChoice.getState().pending).not.toBeNull();
});

describe('a save that fails', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('is tried again after a wait, and not again once it worked', async () => {
    usePortionChoice.setState({ pending: dayChoiceFor('read', false) });
    await renderHook(() => usePendingPortion());
    expect(mockMutate).toHaveBeenCalledTimes(1);
    await act(async () => mockMutate.mock.calls[0][1].onError());
    // Nothing yet: the wait has not passed.
    expect(mockMutate).toHaveBeenCalledTimes(1);
    await act(async () => jest.advanceTimersByTime(PENDING_RETRY_MS[0]!));
    expect(mockMutate).toHaveBeenCalledTimes(2);
    expect(usePortionChoice.getState().pending).not.toBeNull();
    await act(async () => mockMutate.mock.calls[1][1].onSuccess());
    expect(usePortionChoice.getState().pending).toBeNull();
    await act(async () => jest.advanceTimersByTime(120_000));
    expect(mockMutate).toHaveBeenCalledTimes(2);
  });

  it('is tried again when the app comes to the front, but never while a save is in flight', async () => {
    let onChange: (s: string) => void = () => {};
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, fn: (s: string) => void) => {
      onChange = fn;
      return { remove: jest.fn() };
    }) as never);
    usePortionChoice.setState({ pending: dayChoiceFor('read', false) });
    await renderHook(() => usePendingPortion());
    expect(mockMutate).toHaveBeenCalledTimes(1);
    await act(async () => onChange('active'));
    expect(mockMutate).toHaveBeenCalledTimes(1);
    await act(async () => mockMutate.mock.calls[0][1].onError());
    await act(async () => onChange('active'));
    expect(mockMutate).toHaveBeenCalledTimes(2);
  });

  it('gives up after the bounded retries, leaving the day pending for the next mount', async () => {
    usePortionChoice.setState({ pending: dayChoiceFor('read', false) });
    await renderHook(() => usePendingPortion());
    for (let i = 0; i <= PENDING_RETRY_MS.length; i++) {
      await act(async () => mockMutate.mock.calls[i][1].onError());
      await act(async () => jest.advanceTimersByTime(PENDING_RETRY_MS[i] ?? 0));
    }
    expect(mockMutate).toHaveBeenCalledTimes(PENDING_RETRY_MS.length + 1);
    await act(async () => jest.advanceTimersByTime(600_000));
    expect(mockMutate).toHaveBeenCalledTimes(PENDING_RETRY_MS.length + 1);
    expect(usePortionChoice.getState().pending).not.toBeNull();
  });
});

it('a day picked on this phone before it became a child\'s is dropped, never saved to the child', async () => {
  // The welcome was answered here as a guest; a parent then set the phone up for a child with no Daily Portion.
  mockChild = true;
  usePortionChoice.setState({ pending: dayChoiceFor('both', true) });
  await renderHook(() => usePendingPortion());
  expect(mockMutate).not.toHaveBeenCalled();
  expect(usePortionChoice.getState().pending).toBeNull();
});
