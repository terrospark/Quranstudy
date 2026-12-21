import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { supabase } from '../supabase';
import { useRevokeDevice } from '../childLogin';

jest.mock('../supabase', () => ({
  supabase: { auth: { getSession: jest.fn() } },
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));

const fetchMock = jest.fn();
let qc: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={qc}>{children}</QueryClientProvider>
);

beforeEach(() => {
  jest.resetAllMocks();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  (supabase.auth.getSession as jest.Mock).mockResolvedValue({ data: { session: { access_token: 'tok' } } });
  qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
});
afterEach(() => qc.clear());

describe('useRevokeDevice', () => {
  it('refreshes the phones and the Quran Lock, which may have lost its phone', async () => {
    fetchMock.mockResolvedValue({ status: 204, ok: true, json: async () => { throw new Error('empty'); } });
    const spy = jest.spyOn(qc, 'invalidateQueries');
    const { result } = await renderHook(() => useRevokeDevice('l1'), { wrapper });
    await act(async () => {
      await result.current.mutateAsync('d1');
    });
    expect(spy).toHaveBeenCalledWith({ queryKey: ['child-devices', 'l1'] });
    expect(spy).toHaveBeenCalledWith({ queryKey: ['quran-lock', 'l1'] });
  });
});
