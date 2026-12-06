import type { Session } from '@supabase/supabase-js';
import { secureStorage, supabase } from './supabase';

/**
 * The session saved on this phone, read straight from storage: no network, even when its access token has
 * expired. auth-js refreshes an expired token before getSession() answers, which is a round trip on most
 * cold starts (tokens last an hour); this lets the app open on the saved account meanwhile.
 */
export async function readStoredSession(): Promise<Session | null> {
  try {
    const raw = await secureStorage.getItem(supabase.auth['storageKey']);
    const saved = raw ? (JSON.parse(raw) as Partial<Session>) : null;
    return saved?.refresh_token && saved.user ? (saved as Session) : null;
  } catch {
    return null;
  }
}
