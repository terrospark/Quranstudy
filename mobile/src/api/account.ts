import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { resetSignedOutState } from '../state/reset';
import { api } from './client';
import { localDate } from './queries';
import { supabase } from './supabase';

/** Saves the account's data as JSON in the cache, opens the share sheet, returns the file URI. */
export async function exportMyData(): Promise<string> {
  const data = await api<unknown>('/v1/me/export');
  const file = new File(Paths.cache, `jariya-data-${localDate()}.json`);
  file.create({ overwrite: true });
  file.write(JSON.stringify(data, null, 2));
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json' });
  return file.uri;
}

/** Revoking consent deletes every child profile on the server. */
export function useRevokeConsent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api('/v1/consent/revoke', { method: 'POST' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['me'] });
      void qc.invalidateQueries({ queryKey: ['consent'] });
    },
  });
}

export function useDeleteAccount() {
  return useMutation({
    mutationFn: async () => {
      await api('/v1/me', { method: 'DELETE' });
      try {
        await supabase.auth.signOut();
      } finally {
        resetSignedOutState();
      }
    },
  });
}
