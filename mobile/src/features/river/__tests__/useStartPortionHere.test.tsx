import { act, renderHook } from '@testing-library/react-native';
import { useStartPortionHere } from '../useStartPortionHere';

const mockMutate = jest.fn();
let mockLearner: string | null = 'l1';
let mockState: unknown;
jest.mock('../../../haptics', () => ({ haptics: { success: jest.fn() } }));
jest.mock('../../../api/queries', () => ({
  useActiveLearnerId: () => mockLearner,
  useDailyPortion: () => ({ data: mockState }),
}));
let mockChild = false;
jest.mock('../../../state/childDevice', () => ({ useIsChildDevice: () => mockChild }));
jest.mock('../../../api/family', () => ({
  useSetDailyPortion: () => ({ mutate: mockMutate, isPending: false }),
}));

const settings = { unit: 'pages', amount: 2, reminderTime: '06:00', timezone: 'Asia/Dubai' };
const stateWith = (s: unknown, from = '2:10') => ({ settings: s, portion: s ? { from } : null });

beforeEach(() => {
  mockMutate.mockReset();
  mockLearner = 'l1';
  mockChild = false;
  mockState = stateWith(settings);
});

it('moves the start to the first ayah of the surah and keeps the amount', async () => {
  const { result } = await renderHook(() => useStartPortionHere(36));
  expect(result.current).toMatchObject({ label: 'Start my Daily Portion here', done: false });
  await act(async () => result.current!.start());
  expect(mockMutate.mock.calls[0][0]).toEqual({ ...settings, startPosition: '36:1' });
  await act(async () => mockMutate.mock.calls[0][1].onSuccess());
  expect(result.current).toMatchObject({ label: 'Your Daily Portion starts here', done: true });
  await act(async () => result.current!.start());
  expect(mockMutate).toHaveBeenCalledTimes(1);
});

it('says so when the portion already starts at this surah', async () => {
  mockState = stateWith(settings, '36:1');
  const { result } = await renderHook(() => useStartPortionHere(36));
  expect(result.current?.done).toBe(true);
});

it('gives a Learner with no portion 5 ayat a day from this surah', async () => {
  mockState = stateWith(null);
  const { result } = await renderHook(() => useStartPortionHere(18));
  await act(async () => result.current!.start());
  expect(mockMutate.mock.calls[0][0]).toMatchObject({ unit: 'ayahs', amount: 5, startPosition: '18:1' });
});

it('offers nothing without a Learner, or for a portion counted in minutes', async () => {
  mockState = stateWith({ ...settings, unit: 'minutes' });
  expect((await renderHook(() => useStartPortionHere(36))).result.current).toBeNull();
  mockLearner = null;
  mockState = stateWith(settings);
  expect((await renderHook(() => useStartPortionHere(36))).result.current).toBeNull();
});

it("offers nothing on a child's phone: the Parent sets the Daily Portion", async () => {
  mockChild = true;
  const { result } = await renderHook(() => useStartPortionHere(36));
  expect(result.current).toBeNull();
  expect(mockMutate).not.toHaveBeenCalled();
});
