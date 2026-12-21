import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { CHILD_REQUIRE_ADHKAR_KEY, setChildLockLearner } from '../../features/quranLock/child/bridge';
import { quranSelfLockNative } from '../../native/quranSelfLock';
import { api } from '../client';
import { localDate, useMarkAdhkar, useMarkDone } from '../queries';
import type { DailyPortionState } from '../types';

// The real child-lock bridge runs here; only the native module and the network are faked.
jest.mock('../client', () => {
  class ApiError extends Error {}
  return { api: jest.fn(), ApiError };
});
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../haptics', () => ({ haptics: { warn: jest.fn() } }));
jest.mock('../supabase', () => ({}));
jest.mock('../../features/quranLock/sync', () => ({ unlockForToday: jest.fn() }));
jest.mock('../../features/quranLock/self/bridge', () => ({
  ...jest.requireActual('../../features/quranLock/self/bridge'),
  markSelfLockDone: jest.fn(async () => undefined),
  clearSelfLockDone: jest.fn(async () => undefined),
}));
jest.mock('../../native/quranSelfLock', () => ({
  quranSelfLockNative: {
    markDoneToday: jest.fn(async () => undefined),
    clearDoneToday: jest.fn(async () => undefined),
  },
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const apiMock = api as jest.Mock;
const markDoneToday = quranSelfLockNative.markDoneToday as jest.Mock;

let qc: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
const flush = () => act(async () => new Promise<void>((r) => setTimeout(r, 20)));

const portion = (): DailyPortionState => ({
  settings: null,
  today: { date: localDate(), amountDone: 0, completed: false, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false },
  streak: { current: 0, longest: 0, graceAvailable: true, graceUsedOn: null },
  portion: { from: '1:1', to: '1:2', keys: ['1:1', '1:2'], total: 2, done: ['1:1'], remaining: 1 },
  memorize: null,
  portionError: null,
});

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  await setChildLockLearner('a');
  await AsyncStorage.setItem(CHILD_REQUIRE_ADHKAR_KEY, '1');
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  qc.setQueryData(['daily-portion', 'a'], portion());
  apiMock.mockReturnValue(new Promise(() => {}));
});
afterEach(() => qc.clear());

describe('the phone shield with "Adhkar counts too" on (real child lock bridge)', () => {
  it('the portion first, then the adhkar: the phone is marked done exactly once, on the adhkar', async () => {
    const done = await renderHook(() => useMarkDone('a'), { wrapper });
    const adhkar = await renderHook(() => useMarkAdhkar('a'), { wrapper });
    await act(async () => {
      done.result.current.mutate('1:2');
    });
    await flush();
    expect(markDoneToday).not.toHaveBeenCalled();
    await act(async () => {
      adhkar.result.current.mutate('morning');
    });
    await flush();
    expect(markDoneToday).toHaveBeenCalledTimes(1);
  });

  it('the adhkar first, then the portion: marked done exactly once, on the portion', async () => {
    const done = await renderHook(() => useMarkDone('a'), { wrapper });
    const adhkar = await renderHook(() => useMarkAdhkar('a'), { wrapper });
    await act(async () => {
      adhkar.result.current.mutate('evening');
    });
    await flush();
    expect(markDoneToday).not.toHaveBeenCalled();
    await act(async () => {
      done.result.current.mutate('1:2');
    });
    await flush();
    expect(markDoneToday).toHaveBeenCalledTimes(1);
  });

  it('a saved yesterday with its adhkar ticked does not stand in for today\'s adhkar', async () => {
    // The app stayed open past midnight: the saved day is yesterday's, adhkar ticked, portion unfinished.
    const stale = portion();
    qc.setQueryData(['daily-portion', 'a'], { ...stale, today: { ...stale.today, date: '2020-01-01', adhkarEvening: true } });
    const done = await renderHook(() => useMarkDone('a'), { wrapper });
    await act(async () => {
      done.result.current.mutate('1:2');
    });
    await flush();
    expect(markDoneToday).not.toHaveBeenCalled();
  });
});
