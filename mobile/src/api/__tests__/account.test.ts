import { File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import { createElement, type ReactNode } from 'react';
import { waitFor } from '../../test-utils/waitFor';
import { resetSignedOutState } from '../../state/reset';
import { exportMyData, useDeleteAccount, useRevokeConsent } from '../account';
import { api } from '../client';
import { localDate } from '../queries';
import { supabase } from '../supabase';

jest.mock('../client', () => ({
  api: jest.fn(),
  ApiError: jest.requireActual('../errors').ApiError,
}));
jest.mock('../supabase', () => ({ supabase: { auth: { signOut: jest.fn() } } }));
jest.mock('../../state/reset', () => ({ resetSignedOutState: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));
jest.mock('expo-sharing', () => ({
  shareAsync: jest.fn(async () => undefined),
  isAvailableAsync: jest.fn(async () => true),
}));
jest.mock('expo-file-system', () => {
  const create = jest.fn();
  const write = jest.fn();
  const del = jest.fn();
  const File = jest.fn().mockImplementation((dir: string, name: string) => ({
    uri: `${dir}/${name}`,
    create,
    write,
    delete: del,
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
  (Sharing.isAvailableAsync as jest.Mock).mockResolvedValue(true);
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
    expect(inst.delete).toHaveBeenCalledTimes(1);
  });

  it('throws share_unavailable before fetching or writing when sharing is unavailable', async () => {
    (Sharing.isAvailableAsync as jest.Mock).mockResolvedValue(false);
    await expect(exportMyData()).rejects.toMatchObject({ code: 'share_unavailable' });
    expect(apiMock).not.toHaveBeenCalled();
    expect(File).not.toHaveBeenCalled();
  });

  it('still deletes the file when sharing fails', async () => {
    apiMock.mockResolvedValue({});
    (Sharing.shareAsync as jest.Mock).mockRejectedValueOnce(new Error('cancelled'));
    await expect(exportMyData()).rejects.toThrow('cancelled');
    const inst = (File as unknown as jest.Mock).mock.results[0].value;
    expect(inst.delete).toHaveBeenCalledTimes(1);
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

  it('removes the caches of the child learners that were deleted', async () => {
    qc.setQueryData(['me'], {
      learners: [
        { id: 'self1', kind: 'self' },
        { id: 'c1', kind: 'child' },
      ],
    });
    qc.setQueryData(['daily-portion', 'c1'], 1);
    qc.setQueryData(['hifz', 'c1'], 1);
    qc.setQueryData(['daily-portion', 'self1'], 1);
    apiMock.mockResolvedValue({ status: 'revoked' });
    const { result } = await renderHook(() => useRevokeConsent(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync();
    });
    expect(qc.getQueryData(['daily-portion', 'c1'])).toBeUndefined();
    expect(qc.getQueryData(['hifz', 'c1'])).toBeUndefined();
    expect(qc.getQueryData(['daily-portion', 'self1'])).toBe(1);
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
    expect(resetSignedOutState).toHaveBeenCalledWith({ accountDeleted: true });
  });

  it('sends the Apple code when there is one', async () => {
    apiMock.mockResolvedValue(undefined);
    signOut.mockResolvedValue(undefined);
    const { result } = await renderHook(() => useDeleteAccount(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync('apple-code');
    });
    expect(apiMock).toHaveBeenCalledWith('/v1/me', {
      method: 'DELETE',
      body: { apple_authorization_code: 'apple-code' },
    });
  });

  it('still resolves and resets when signOut rejects', async () => {
    apiMock.mockResolvedValue(undefined);
    signOut.mockRejectedValue(new Error('network'));
    const { result } = await renderHook(() => useDeleteAccount(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync();
    });
    expect(resetSignedOutState).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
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
