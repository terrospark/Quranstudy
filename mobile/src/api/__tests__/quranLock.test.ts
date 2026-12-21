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
  device: { id: 'd1', label: 'Amina phone', platform: 'android' },
  iosStrength: null,
  lastCheckinAt: '2026-11-23T10:00:00.000Z',
  stale: false,
  overrideUntil: null,
  emailAlerts: true,
  requireAdhkar: true,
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
      iosStrength: null,
      lastCheckinAt: null,
      stale: false,
      overrideUntil: null,
      emailAlerts: false,
      requireAdhkar: false,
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

describe('parseQuranLock on iPhone', () => {
  it('reads an old server answer as an Android phone with no strength', () => {
    const { platform: _p, ...device } = view.device;
    const { iosStrength: _s, ...old } = view;
    const v = parseQuranLock({ ...old, device });
    expect(v.device).toEqual({ id: 'd1', label: 'Amina phone', platform: 'android' });
    expect(v.iosStrength).toBeNull();
  });

  it('keeps the platform and the strength of a new answer', () => {
    const v = parseQuranLock({ ...view, device: { id: 'd2', label: "Amina's iPhone", platform: 'ios' }, iosStrength: 'firm' });
    expect(v.device).toEqual({ id: 'd2', label: "Amina's iPhone", platform: 'ios' });
    expect(v.iosStrength).toBe('firm');
    expect(parseQuranLock({ ...view, iosStrength: 'soft' }).iosStrength).toBe('soft');
  });

  it('ignores a platform or strength it does not know', () => {
    const v = parseQuranLock({ ...view, device: { id: 'd', label: 'x', platform: 'windows' }, iosStrength: 'strong' });
    expect(v.device?.platform).toBe('android');
    expect(v.iosStrength).toBeNull();
  });

  it('keeps screen_time_revoked tamper entries and still drops unknown kinds', () => {
    const revoked = { id: 't2', type: 'screen_time_revoked', at: '2026-11-23T11:00:00.000Z' };
    const v = parseQuranLock({ ...view, tamper: [revoked, { id: 't3', type: 'nonsense', at: 'now' }] });
    expect(v.tamper).toEqual([revoked]);
  });

  it('never throws on garbage', () => {
    for (const junk of [undefined, 3, 'x', [], { device: 5, iosStrength: {}, tamper: 'no' }]) {
      expect(() => parseQuranLock(junk)).not.toThrow();
    }
    expect(parseQuranLock({ device: 5 }).device).toBeNull();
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
