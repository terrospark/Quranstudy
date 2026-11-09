import { File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import { createElement, type ReactNode } from 'react';
import { resetSignedOutState } from '../../state/reset';
import { exportMyData, useDeleteAccount, useRevokeConsent } from '../account';
import { api } from '../client';
import { localDate } from '../queries';
import { supabase } from '../supabase';

jest.mock('../client', () => ({ api: jest.fn() }));
jest.mock('../supabase', () => ({ supabase: { auth: { signOut: jest.fn() } } }));
jest.mock('../../state/reset', () => ({ resetSignedOutState: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn(async () => undefined) }));
jest.mock('expo-file-system', () => {
  const create = jest.fn();
  const write = jest.fn();
  const File = jest.fn().mockImplementation((dir: string, name: string) => ({
    uri: `${dir}/${name}`,
    create,
    write,
  }));
  return { File, Paths: { cache: 'file:///cache' } };
});

const apiMock = api as jest.Mock;
const signOut = supabase.auth.signOut as jest.Mock;

let qc: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(QueryClientProvider, { client: qc }, children);
beforeEach(() => {
  jest.clearAllMocks();
  qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
});

describe('exportMyData', () => {
  it('writes the export to the cache directory, shares it and returns the path', async () => {
    apiMock.mockResolvedValue({ exported_at: 'x', learners: [] });
    const path = await exportMyData();
    const name = `jariya-data-${localDate()}.json`;
    expect(apiMock).toHaveBeenCalledWith('/v1/me/export');
    expect(File).toHaveBeenCalledWith('file:///cache', name);
    const inst = (File as unknown as jest.Mock).mock.results[0].value;
    expect(inst.create).toHaveBeenCalledWith({ overwrite: true });
    expect(inst.write).toHaveBeenCalledWith(JSON.stringify({ exported_at: 'x', learners: [] }, null, 2));
    expect(Sharing.shareAsync).toHaveBeenCalledWith(`file:///cache/${name}`, {
      mimeType: 'application/json',
      UTI: 'public.json',
    });
    expect(path).toBe(`file:///cache/${name}`);
  });
});

describe('useRevokeConsent', () => {
  it('posts the revoke and refreshes /me and consent', async () => {
    apiMock.mockResolvedValue({ status: 'revoked' });
    const spy = jest.spyOn(qc, 'invalidateQueries');
    const { result } = await renderHook(() => useRevokeConsent(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync();
    });
    expect(apiMock).toHaveBeenCalledWith('/v1/consent/revoke', { method: 'POST' });
    expect(spy).toHaveBeenCalledWith({ queryKey: ['me'] });
    expect(spy).toHaveBeenCalledWith({ queryKey: ['consent'] });
  });
});

describe('useDeleteAccount', () => {
  it('deletes, then resets local state and signs out', async () => {
    const order: string[] = [];
    apiMock.mockImplementation(async () => void order.push('delete'));
    signOut.mockImplementation(async () => void order.push('signOut'));
    (resetSignedOutState as jest.Mock).mockImplementation(() => void order.push('reset'));
    const { result } = await renderHook(() => useDeleteAccount(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync();
    });
    expect(apiMock).toHaveBeenCalledWith('/v1/me', { method: 'DELETE' });
    expect(order).toEqual(['delete', 'signOut', 'reset']);
  });

  it('does not sign out when the delete fails', async () => {
    apiMock.mockRejectedValue(new Error('boom'));
    const { result } = await renderHook(() => useDeleteAccount(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync().catch(() => undefined);
    });
    expect(signOut).not.toHaveBeenCalled();
    expect(resetSignedOutState).not.toHaveBeenCalled();
  });
});
