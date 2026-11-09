import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { haptics } from '../../haptics';
import { useCelebration, useLearner } from '../../state/learner';
import { api } from '../client';
import { useFamilyWeek } from '../family';
import { localDate, useActiveLearnerId, useMarkDone } from '../queries';
import type { WirdState } from '../types';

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
jest.mock('../../haptics', () => ({ haptics: { warn: jest.fn() } }));
jest.mock('../supabase', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));

const apiMock = api as jest.Mock;

// RTL's waitFor deadlocks with react-query here, so poll inside act instead.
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
afterEach(() => qc.clear());

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={qc}>{children}</QueryClientProvider>
);

beforeEach(() => {
  jest.resetAllMocks();
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  useLearner.setState({ learnerId: null });
  useCelebration.setState({ pending: false });
});

const meJson = {
  learners: [
    { id: 'kid', kind: 'child', nickname: 'Sara' },
    { id: 'adult', kind: 'self', nickname: 'Omar' },
  ],
};

describe('useActiveLearnerId', () => {
  it('is null while /v1/me loads', async () => {
    apiMock.mockReturnValue(new Promise(() => {}));
    const { result } = await renderHook(() => useActiveLearnerId(), { wrapper });
    expect(result.current).toBeNull();
  });

  it('returns the stored id when it is in /v1/me', async () => {
    apiMock.mockResolvedValue(meJson);
    useLearner.setState({ learnerId: 'kid' });
    const { result } = await renderHook(() => useActiveLearnerId(), { wrapper });
    await waitFor(() => expect(result.current).toBe('kid'));
  });

  it('falls back to the default adult when the stored id is gone', async () => {
    apiMock.mockResolvedValue(meJson);
    useLearner.setState({ learnerId: 'deleted' });
    const { result } = await renderHook(() => useActiveLearnerId(), { wrapper });
    await waitFor(() => expect(result.current).toBe('adult'));
  });
});

function wird(remaining: number, done: string[]): WirdState {
  return {
    settings: null,
    today: { date: '', amountDone: 0, completed: false },
    streak: { current: 0, longest: 0, graceAvailable: true, graceUsedOn: null },
    portion: { from: '1:1', to: '1:2', keys: ['1:1', '1:2'], total: 2, done, remaining },
    portionError: null,
  };
}
const wirdJson = (remaining: number, done: string[]) => ({
  portion: { from: '1:1', to: '1:2', keys: ['1:1', '1:2'], total: 2, done, remaining },
});

describe('useMarkDone', () => {
  it('updates optimistically, then rolls back and warns on error', async () => {
    qc.setQueryData(['wird', 'a'], wird(2, []));
    let reject: (e: Error) => void = () => {};
    apiMock.mockReturnValue(new Promise((_, r) => (reject = r)));
    const { result } = await renderHook(() => useMarkDone('a'), { wrapper });

    await act(async () => {
      result.current.mutate('1:1');
    });
    await waitFor(() =>
      expect(qc.getQueryData<WirdState>(['wird', 'a'])?.portion).toMatchObject({ done: ['1:1'], remaining: 1 }),
    );
    await act(async () => {
      reject(new Error('boom'));
    });
    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(qc.getQueryData<WirdState>(['wird', 'a'])?.portion).toMatchObject({ done: [], remaining: 2 });
    expect(haptics.warn).toHaveBeenCalledTimes(1);
    expect(useCelebration.getState().pending).toBe(false);
  });

  it('marks a celebration when remaining goes from >0 to 0', async () => {
    qc.setQueryData(['wird', 'a'], wird(1, ['1:1']));
    apiMock.mockResolvedValue(wirdJson(0, ['1:1', '1:2']));
    const { result } = await renderHook(() => useMarkDone('a'), { wrapper });
    await act(async () => {
      result.current.mutate('1:2');
    });
    await waitFor(() => expect(useCelebration.getState().pending).toBe(true));
    expect(apiMock.mock.calls[0][0]).toBe('/v1/learners/a/wird/done');
  });

  it('a mark-done invalidates history and the week line updates', async () => {
    qc.setQueryData(['wird', 'a'], wird(1, ['1:1']));
    let amount = 1;
    apiMock.mockImplementation(async (path: string) =>
      path.includes('/wird/history')
        ? { days: [{ date: localDate(), amount_done: amount, completed: false }] }
        : wirdJson(0, ['1:1', '1:2']),
    );
    const { result } = await renderHook(
      () => ({ week: useFamilyWeek(['a']), mark: useMarkDone('a') }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.week.data).toEqual({ a: 1 }));
    amount = 2;
    await act(async () => {
      result.current.mark.mutate('1:2');
    });
    await waitFor(() => expect(result.current.week.data).toEqual({ a: 2 }));
    const historyCalls = apiMock.mock.calls.filter(([p]) => String(p).includes('/wird/history'));
    expect(historyCalls).toHaveLength(2);
  });

  it('does not celebrate when remaining was already 0', async () => {
    qc.setQueryData(['wird', 'a'], wird(0, ['1:1', '1:2']));
    apiMock.mockResolvedValue(wirdJson(0, ['1:1', '1:2']));
    const { result } = await renderHook(() => useMarkDone('a'), { wrapper });
    await act(async () => {
      result.current.mutate('1:2');
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(useCelebration.getState().pending).toBe(false);
  });

  it('does not post without a learner', async () => {
    const { result } = await renderHook(() => useMarkDone(null), { wrapper });
    await act(async () => {
      result.current.mutate('1:1');
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(apiMock).not.toHaveBeenCalled();
    expect(result.current.error).toMatchObject({ code: 'no_learner' });
  });
});
