import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { enqueue } from '../../sync/outbox';
import { api, ApiError } from '../client';
import { useMarkAdhkar } from '../queries';
import type { DailyPortionState } from '../types';

jest.mock('../client', () => {
  class ApiError extends Error {
    status: number;
    code?: string;
    constructor(status: number, code?: string, message?: string) {
      super(message);
      this.status = status;
      this.code = code;
    }
  }
  return { api: jest.fn(), ApiError };
});
jest.mock('../supabase', () => ({}));
jest.mock('../../haptics', () => ({ haptics: { warn: jest.fn() } }));
jest.mock('../../sync/identity', () => ({ currentUserId: jest.fn(async () => 'user-1') }));
jest.mock('../../sync/outbox', () => ({ enqueue: jest.fn(async () => undefined) }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));

const apiMock = api as jest.Mock;
const enqueueMock = enqueue as jest.Mock;

async function waitFor(check: () => void, tries = 50): Promise<void> {
  for (let i = 0; ; i++) {
    try {
      check();
      return;
    } catch (e) {
      if (i >= tries) throw e;
      await act(async () => {
        await new Promise<void>((r) => setTimeout(r, 10));
      });
    }
  }
}

let qc: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={qc}>{children}</QueryClientProvider>
);

const state = (over: Partial<DailyPortionState['today']> = {}): DailyPortionState => ({
  settings: {
    unit: 'ayahs',
    amount: 2,
    reminderTime: null,
    ways: 'read',
    memorizeUnit: null,
    memorizeAmount: null,
    memorizeStartPosition: null,
    timezone: 'Africa/Lagos',
    includeAdhkar: true,
  },
  today: {
    date: '2026-12-21',
    amountDone: 0,
    completed: false,
    completedBy: null,
    memorizeDone: 0,
    adhkarMorning: false,
    adhkarEvening: false,
    ...over,
  },
  streak: { current: 0, longest: 0, graceAvailable: true, graceUsedOn: null },
  portion: null,
  memorize: null,
  portionError: null,
});

beforeEach(() => {
  jest.resetAllMocks();
  (jest.requireMock('../../sync/identity').currentUserId as jest.Mock).mockResolvedValue('user-1');
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
});
afterEach(() => qc.clear());

describe('useMarkAdhkar', () => {
  it('posts the slot, the stored-zone date and a request id, and caches the answer', async () => {
    qc.setQueryData(['daily-portion', 'a'], state());
    apiMock.mockResolvedValue({
      settings: { include_adhkar: true, timezone: 'Africa/Lagos' },
      today: { date: '2026-12-21', amount_done: 0, completed: false, adhkar_morning: true, adhkar_evening: false },
    });
    const { result } = await renderHook(() => useMarkAdhkar('a'), { wrapper });
    await act(async () => {
      result.current.mutate('morning');
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const [path, init] = apiMock.mock.calls[0];
    expect(path).toBe('/v1/learners/a/daily-portion/adhkar');
    expect(init.method).toBe('POST');
    expect(init.body.slot).toBe('morning');
    expect(init.body.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(typeof init.body.request_id).toBe('string');
    expect(qc.getQueryData<DailyPortionState>(['daily-portion', 'a'])?.today.adhkarMorning).toBe(true);
  });

  it('ticks the slot in the cache straight away', async () => {
    qc.setQueryData(['daily-portion', 'a'], state());
    apiMock.mockReturnValue(new Promise(() => {}));
    const { result } = await renderHook(() => useMarkAdhkar('a'), { wrapper });
    await act(async () => {
      result.current.mutate('evening');
    });
    await waitFor(() => expect(qc.getQueryData<DailyPortionState>(['daily-portion', 'a'])?.today.adhkarEvening).toBe(true));
    expect(qc.getQueryData<DailyPortionState>(['daily-portion', 'a'])?.today.adhkarMorning).toBe(false);
  });

  it('queues the write offline with its own outbox type and keeps the tick', async () => {
    qc.setQueryData(['daily-portion', 'a'], state());
    apiMock.mockRejectedValue(new ApiError(0, 'offline', 'offline'));
    const { result } = await renderHook(() => useMarkAdhkar('a'), { wrapper });
    await act(async () => {
      result.current.mutate('morning');
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(enqueueMock).toHaveBeenCalledTimes(1);
    const [userId, write] = enqueueMock.mock.calls[0];
    expect(userId).toBe('user-1');
    expect(write).toMatchObject({
      type: 'daily_portion_adhkar',
      method: 'POST',
      path: '/v1/learners/a/daily-portion/adhkar',
      learnerId: 'a',
      body: { slot: 'morning' },
    });
    expect(write.body.request_id).toBe(write.requestId);
    expect(qc.getQueryData<DailyPortionState>(['daily-portion', 'a'])?.today.adhkarMorning).toBe(true);
  });

  it('puts the cache back when the server refuses', async () => {
    qc.setQueryData(['daily-portion', 'a'], state());
    apiMock.mockRejectedValue(new ApiError(409, 'conflict', 'no'));
    const { result } = await renderHook(() => useMarkAdhkar('a'), { wrapper });
    await act(async () => {
      result.current.mutate('morning');
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(qc.getQueryData<DailyPortionState>(['daily-portion', 'a'])?.today.adhkarMorning).toBe(false);
  });

  it('does not touch the lock or complete the day', async () => {
    qc.setQueryData(['daily-portion', 'a'], state());
    apiMock.mockResolvedValue({ today: { date: '2026-12-21', completed: false, adhkar_morning: true } });
    const { result } = await renderHook(() => useMarkAdhkar('a'), { wrapper });
    await act(async () => {
      result.current.mutate('morning');
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(qc.getQueryData<DailyPortionState>(['daily-portion', 'a'])?.today.completed).toBe(false);
  });
});
