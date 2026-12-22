import { useWelcome } from '../../state/welcome';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { waitFor } from '../../test-utils/waitFor';
import { ApiError } from '../client';
import {
  GOAL_LABELS,
  LEVEL_LABELS,
  useAddChild,
  useConsent,
  useRemoveLearner,
  useRequestConsent,
  useSetDailyPortion,
  useUpdateLearner,
  useDailyPortionHistory,
} from '../family';
import { localDate } from '../queries';
import { supabase } from '../supabase';

jest.mock('../../state/reset', () => ({ resetSignedOutState: jest.fn() }));
jest.mock('../supabase', () => ({
  supabase: { auth: { getSession: jest.fn(), refreshSession: jest.fn(), signOut: jest.fn() } },
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));

const fetchMock = jest.fn();
const reply = (status: number, body?: unknown) => ({
  status,
  ok: status >= 200 && status < 300,
  json: async () => body,
});
const call = (n = 0) => {
  const [url, init] = fetchMock.mock.calls[n];
  return {
    path: String(url).replace(/^https?:\/\/[^/]+/, ''),
    method: init.method as string,
    body: init.body ? JSON.parse(init.body) : undefined,
  };
};

let qc: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={qc}>{children}</QueryClientProvider>
);
beforeEach(() => {
  jest.resetAllMocks();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  (supabase.auth.getSession as jest.Mock).mockResolvedValue({
    data: { session: { access_token: 'tok' } },
  });
  qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
});
afterEach(() => qc.clear());

const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return localDate(d);
};

describe('labels', () => {
  beforeEach(() => useWelcome.setState({ done: true }));

  it('has a label for every level and goal', () => {
    expect(LEVEL_LABELS.cannot_read).toBe('Starting out');
    expect(LEVEL_LABELS.memorizing).toBe('Memorizing');
    expect(GOAL_LABELS.learn_to_read).toBe('Learn to read');
    expect(GOAL_LABELS.daily_reading).toBe('Daily reading');
  });
});

describe('useConsent', () => {
  it('returns the server status', async () => {
    fetchMock.mockResolvedValue(reply(200, { status: 'confirmed' }));
    const { result } = await renderHook(() => useConsent(), { wrapper });
    await waitFor(() => expect(result.current.data).toBe('confirmed'));
    expect(call().path).toBe('/v1/consent');
  });
});

describe('useDailyPortionHistory', () => {
  it('fills gaps to 14 days, oldest first, marking missing days missed', async () => {
    fetchMock.mockResolvedValue(
      reply(200, {
        days: [
          { date: daysAgo(0), amount_done: 5, completed: true },
          { date: daysAgo(3), amount_done: 1, completed: false },
          { date: daysAgo(5), amount_done: 5, completed: true },
        ],
      }),
    );
    const { result } = await renderHook(() => useDailyPortionHistory('l1'), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    const days = result.current.data!;
    expect(days).toHaveLength(14);
    expect(days[0].date).toBe(daysAgo(13));
    expect(days[13]).toEqual({ date: daysAgo(0), status: 'done' });
    expect(days[10]).toEqual({ date: daysAgo(3), status: 'missed' });
    expect(days[8]).toEqual({ date: daysAgo(5), status: 'done' });
    expect(days[1].status).toBe('missed');
    const paths = fetchMock.mock.calls.map(([u]) => String(u).replace(/^https?:\/\/[^/]+/, ''));
    expect(paths).toContain(`/v1/learners/l1/daily-portion/history?from=${daysAgo(13)}&to=${daysAgo(0)}`);
  });

  it('turns a missed day into grace when the daily portion loads later, without refetching history', async () => {
    const dailyPortionBody = (graceUsedOn: string | null) => ({
      settings: null,
      today: { date: daysAgo(0), amount_done: 0, completed: false },
      streak: { current: 0, longest: 0, graceAvailable: false, graceUsedOn },
    });
    let releaseDailyPortion: () => void = () => undefined;
    const dailyPortionGate = new Promise<void>((r) => (releaseDailyPortion = r));
    fetchMock.mockImplementation(async (url: string) => {
      if (url.includes('/daily-portion/history')) return reply(200, { days: [] });
      await dailyPortionGate;
      return reply(200, dailyPortionBody(daysAgo(2)));
    });
    const { result } = await renderHook(() => useDailyPortionHistory('l1'), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.data![11].status).toBe('missed');
    releaseDailyPortion();
    await waitFor(() => expect(result.current.data![11].status).toBe('grace'));
    const historyCalls = fetchMock.mock.calls.filter(([u]) => String(u).includes('/daily-portion/history'));
    expect(historyCalls).toHaveLength(1);
  });
});

describe('mutations', () => {
  it('useAddChild sends the exact body and refreshes /me', async () => {
    fetchMock.mockResolvedValue(reply(201, { learner: { id: 'c1' } }));
    const spy = jest.spyOn(qc, 'invalidateQueries');
    const { result } = await renderHook(() => useAddChild(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({
        nickname: 'Yusuf',
        ageBand: 'under_13',
        level: 'reads_slowly',
        goal: 'memorize',
      });
    });
    expect(call()).toEqual({
      path: '/v1/learners',
      method: 'POST',
      body: {
        kind: 'child',
        nickname: 'Yusuf',
        age_band: 'under_13',
        level: 'reads_slowly',
        goal: 'memorize',
      },
    });
    expect(spy).toHaveBeenCalledWith({ queryKey: ['me'] });
  });

  it('useAddChild surfaces the server consent_required code verbatim', async () => {
    fetchMock.mockResolvedValue(
      reply(403, {
        error: { code: 'consent_required', message: 'Parental consent must be confirmed first' },
      }),
    );
    const { result } = await renderHook(() => useAddChild(), { wrapper });
    let caught: unknown;
    await act(async () => {
      try {
        await result.current.mutateAsync({
          nickname: 'Yusuf',
          ageBand: 'under_13',
          level: 'cannot_read',
          goal: 'learn_to_read',
        });
      } catch (e) {
        caught = e;
      }
    });
    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).code).toBe('consent_required');
    expect((caught as ApiError).status).toBe(403);
  });

  it('useRequestConsent posts and refreshes consent and /me', async () => {
    fetchMock.mockResolvedValue(reply(202, { status: 'pending' }));
    const spy = jest.spyOn(qc, 'invalidateQueries');
    const { result } = await renderHook(() => useRequestConsent(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync();
    });
    expect(call()).toMatchObject({ path: '/v1/consent/request', method: 'POST' });
    expect(spy).toHaveBeenCalledWith({ queryKey: ['consent'] });
    expect(spy).toHaveBeenCalledWith({ queryKey: ['me'] });
  });

  it('useUpdateLearner PATCHes only the given fields', async () => {
    fetchMock.mockResolvedValue(reply(200, { learner: { id: 'c1' } }));
    const { result } = await renderHook(() => useUpdateLearner('c1'), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ nickname: 'Yus', goal: 'understand' });
    });
    expect(call()).toEqual({
      path: '/v1/learners/c1',
      method: 'PATCH',
      body: { nickname: 'Yus', goal: 'understand' },
    });
  });

  it('useRemoveLearner DELETEs and removes (not refetches) that learner caches', async () => {
    qc.setQueryData(['daily-portion', 'c1'], 1);
    qc.setQueryData(['hifz-target', 'c1'], 1);
    qc.setQueryData(['daily-portion', 'other'], 1);
    const inv = jest.spyOn(qc, 'invalidateQueries');
    fetchMock.mockResolvedValue({ status: 204, ok: true, json: async () => { throw new Error('empty'); } });
    const { result } = await renderHook(() => useRemoveLearner('c1'), { wrapper });
    await act(async () => {
      await result.current.mutateAsync();
    });
    expect(qc.getQueryData(['daily-portion', 'c1'])).toBeUndefined();
    expect(qc.getQueryData(['hifz-target', 'c1'])).toBeUndefined();
    expect(qc.getQueryData(['daily-portion', 'other'])).toBe(1);
    expect(inv).not.toHaveBeenCalledWith({ queryKey: ['daily-portion', 'c1'] });
    expect(inv).toHaveBeenCalledWith({ queryKey: ['me'] });
  });

  it('useRemoveLearner also drops the learner\'s Quran Lock, phones and sign-in', async () => {
    for (const k of ['quran-lock', 'child-devices', 'child-login']) {
      qc.setQueryData([k, 'c1'], 1);
      qc.setQueryData([k, 'other'], 1);
    }
    fetchMock.mockResolvedValue({ status: 204, ok: true, json: async () => { throw new Error('empty'); } });
    const { result } = await renderHook(() => useRemoveLearner('c1'), { wrapper });
    await act(async () => {
      await result.current.mutateAsync();
    });
    for (const k of ['quran-lock', 'child-devices', 'child-login']) {
      expect(qc.getQueryData([k, 'c1'])).toBeUndefined();
      expect(qc.getQueryData([k, 'other'])).toBe(1);
    }
  });

  it('useSetDailyPortion refreshes the Quran Lock, which waits for a goal', async () => {
    fetchMock.mockResolvedValue(reply(200, { settings: {} }));
    const spy = jest.spyOn(qc, 'invalidateQueries');
    const { result } = await renderHook(() => useSetDailyPortion('l1'), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ unit: 'pages', amount: 2, reminderTime: null, timezone: 'Africa/Lagos' });
    });
    expect(spy).toHaveBeenCalledWith({ queryKey: ['quran-lock', 'l1'] });
  });

  it('useRemoveLearner DELETEs the learner', async () => {
    fetchMock.mockResolvedValue({ status: 204, ok: true, json: async () => { throw new Error('empty'); } });
    const { result } = await renderHook(() => useRemoveLearner('c1'), { wrapper });
    await act(async () => {
      await result.current.mutateAsync();
    });
    expect(call()).toMatchObject({ path: '/v1/learners/c1', method: 'DELETE' });
  });

  it('useSetDailyPortion PUTs the daily portion body and refreshes the daily portion', async () => {
    fetchMock.mockResolvedValue(reply(200, { settings: {} }));
    const spy = jest.spyOn(qc, 'invalidateQueries');
    const { result } = await renderHook(() => useSetDailyPortion('l1'), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({
        unit: 'pages',
        amount: 2,
        reminderTime: '06:30',
        timezone: 'Africa/Lagos',
      });
    });
    expect(call()).toEqual({
      path: '/v1/learners/l1/daily-portion',
      method: 'PUT',
      body: { unit: 'pages', amount: 2, reminder_time: '06:30', timezone: 'Africa/Lagos' },
    });
    expect(spy).toHaveBeenCalledWith({ queryKey: ['daily-portion', 'l1'] });
  });

  it('useSetDailyPortion sends the ways and memorize fields only when given', async () => {
    fetchMock.mockResolvedValue(reply(200, { settings: {} }));
    const { result } = await renderHook(() => useSetDailyPortion('l1'), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({
        unit: 'juz',
        amount: 1,
        reminderTime: null,
        timezone: 'Africa/Lagos',
        ways: 'either',
        memorizeUnit: 'ayahs',
        memorizeAmount: 3,
        memorizeStartPosition: '78:1',
      });
    });
    expect(call()).toEqual({
      path: '/v1/learners/l1/daily-portion',
      method: 'PUT',
      body: {
        unit: 'juz',
        amount: 1,
        reminder_time: null,
        timezone: 'Africa/Lagos',
        ways: 'either',
        memorize_unit: 'ayahs',
        memorize_amount: 3,
        memorize_start_position: '78:1',
      },
    });
  });
});
