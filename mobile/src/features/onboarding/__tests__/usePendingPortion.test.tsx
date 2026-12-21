import { renderHook } from '@testing-library/react-native';
import { usePendingPortion } from '../usePendingPortion';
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
jest.mock('../../../api/family', () => ({ useSetDailyPortion: () => ({ mutate: mockMutate, isPending: false }) }));

beforeEach(() => {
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
