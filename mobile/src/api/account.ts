import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { resetSignedOutState } from '../state/reset';
import { ApiError, api } from './client';
import { removeLearnerQueries } from './family';
import { localDate } from './queries';
import { supabase } from './supabase';
import type { Me } from './types';
import { onlyOne } from '../ui/tapGuard';

/** Saves the account's data as JSON in the cache, opens the share sheet, returns the file URI. */
export async function exportMyData(): Promise<string> {
  if (!(await Sharing.isAvailableAsync())) {
    throw new ApiError(0, 'share_unavailable', "Sharing isn't available on this device.");
  }
  const data = await api<unknown>('/v1/me/export');
  const file = new File(Paths.cache, `jariya-data-${localDate()}.json`);
  file.create({ overwrite: true });
  file.write(JSON.stringify(data, null, 2));
  const uri = file.uri;
  try {
    await onlyOne('share-sheet', () => Sharing.shareAsync(uri, { mimeType: 'application/json', UTI: 'public.json' }));
  } finally {
    // The export holds personal data; do not leave it in the cache.
    try {
      file.delete();
    } catch {
      /* already gone */
    }
  }
  return uri;
}

/** Revoking consent deletes every child profile on the server. */
export function useRevokeConsent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      // The server deletes all child profiles; note them before /me changes.
      const children = (qc.getQueryData<Me>(['me'])?.learners ?? []).filter((l) => l.kind === 'child');
      await api('/v1/consent/revoke', { method: 'POST' });
      return children.map((l) => l.id);
    },
    onSuccess: (childIds) => {
      for (const id of childIds) removeLearnerQueries(qc, id);
      void qc.invalidateQueries({ queryKey: ['me'] });
      void qc.invalidateQueries({ queryKey: ['consent'] });
    },
  });
}

export function useDeleteAccount() {
  return useMutation({
    /** appleCode: a fresh Sign in with Apple code, so the server can revoke Apple access. */
    mutationFn: async (appleCode?: string) => {
      await api('/v1/me', {
        method: 'DELETE',
        ...(appleCode ? { body: { apple_authorization_code: appleCode } } : {}),
      });
      try {
        await supabase.auth.signOut();
      } catch {
        // The account is already gone; local state must still be cleared.
      } finally {
        resetSignedOutState({ accountDeleted: true });
      }
    },
  });
}
