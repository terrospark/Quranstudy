import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import { createElement, type ReactNode } from 'react';
import { waitFor } from '../../test-utils/waitFor';
import { api } from '../client';
import {
  parseQuranLock,
  useEndOverride,
  useQuranLock,
  useStartOverride,
  useUpdateQuranLock,
} from '../quranLock';

jest.mock('../client', () => ({ api: jest.fn() }));
jest.mock('../supabase', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));

const apiMock = api as jest.Mock;

const view = {
  enabled: true,
  lockStartTime: '16:00',
  allowlist: [{ package: 'com.whatsapp', label: 'WhatsApp' }],
  device: { id: 'd1', label: 'Amina phone' },
  lastCheckinAt: '2026-11-23T10:00:00.000Z',
  stale: false,
  overrideUntil: null,
  emailAlerts: true,
  goalReady: true,
  tamper: [{ id: 't1', type: 'service_stopped', at: '2026-11-23T09:00:00.000Z' }],
};

let qc: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(QueryClientProvider, { client: qc }, children);

beforeEach(() => {
  jest.resetAllMocks();
  qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
});
afterEach(() => qc.clear());

describe('parseQuranLock', () => {
  it('reads the server view', () => {
    expect(parseQuranLock(view)).toEqual(view);
  });

  it('falls back to a safe, switched-off view for junk', () => {
    expect(parseQuranLock(null)).toEqual({
      enabled: false,
      lockStartTime: '16:00',
      allowlist: [],
      device: null,
      lastCheckinAt: null,
      stale: false,
      overrideUntil: null,
      emailAlerts: false,
      goalReady: false,
      tamper: [],
    });
  });

  it('drops malformed allowlist and tamper entries', () => {
    const v = parseQuranLock({
      ...view,
      allowlist: [{ package: 'a.b', label: 'Ok' }, { package: 3 }, 'x'],
      tamper: [{ id: 't', type: 'nonsense', at: 'now' }, view.tamper[0]],
    });
    expect(v.allowlist).toEqual([{ package: 'a.b', label: 'Ok' }]);
    expect(v.tamper).toEqual([view.tamper[0]]);
  });
});

describe('useQuranLock', () => {
  it('fetches the learner view under the quran-lock key', async () => {
    apiMock.mockResolvedValue(view);
    const { result } = await renderHook(() => useQuranLock('a'), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual(view));
    expect(apiMock.mock.calls[0][0]).toBe('/v1/learners/a/quran-lock');
    expect(qc.getQueryData(['quran-lock', 'a'])).toEqual(view);
  });

  it('does not fetch without a learner', async () => {
    await renderHook(() => useQuranLock(null), { wrapper });
    expect(apiMock).not.toHaveBeenCalled();
  });
});

describe('useUpdateQuranLock', () => {
  it('PUTs the changes and stores the returned view', async () => {
    apiMock.mockResolvedValue({ ...view, lockStartTime: '17:30' });
    const { result } = await renderHook(() => useUpdateQuranLock('a'), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ lockStartTime: '17:30', parentPin: '123456' });
    });
    expect(apiMock).toHaveBeenCalledWith('/v1/learners/a/quran-lock', {
      method: 'PUT',
      body: { lockStartTime: '17:30', parentPin: '123456' },
    });
    expect(qc.getQueryData<{ lockStartTime: string }>(['quran-lock', 'a'])?.lockStartTime).toBe('17:30');
  });
});

describe('overrides', () => {
  it('starts an unlock and refreshes the view', async () => {
    apiMock.mockResolvedValue({ overrideUntil: '2026-11-23T12:00:00.000Z' });
    const spy = jest.spyOn(qc, 'invalidateQueries');
    const { result } = await renderHook(() => useStartOverride('a'), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ minutes: 30, parentPin: '123456' });
    });
    expect(apiMock).toHaveBeenCalledWith('/v1/learners/a/quran-lock/override', {
      method: 'POST',
      body: { minutes: 30, parentPin: '123456' },
    });
    expect(spy).toHaveBeenCalledWith({ queryKey: ['quran-lock', 'a'] });
  });

  it('ends an unlock early and refreshes the view', async () => {
    apiMock.mockResolvedValue({ overrideUntil: null });
    const spy = jest.spyOn(qc, 'invalidateQueries');
    const { result } = await renderHook(() => useEndOverride('a'), { wrapper });
    await act(async () => {
      await result.current.mutateAsync();
    });
    expect(apiMock).toHaveBeenCalledWith('/v1/learners/a/quran-lock/override', { method: 'DELETE' });
    expect(spy).toHaveBeenCalledWith({ queryKey: ['quran-lock', 'a'] });
  });
});
