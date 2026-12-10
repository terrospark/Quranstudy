import { AuthClient } from '@supabase/auth-js';
import { AppState } from 'react-native';
import { config } from '../config';
import { secureStorage } from './authStorage';

export { secureStorage } from './authStorage';
export { splitByBytes } from './splitByBytes';

/**
 * The app only uses Supabase for sign-in, so it builds the auth client alone rather than the full
 * supabase-js client (which also bundles the database, storage, realtime and functions clients).
 * Everything here mirrors what supabase-js 2.x passes its auth client, so a saved session keeps
 * working: the same storage key (`sb-<project ref>-auth-token`), the same headers and the same
 * auth URL. `supabaseAuthParity.test.ts` checks this against supabase-js itself.
 */
export function authClientOptions(url: string, key: string) {
  const trimmed = url.trim();
  if (!trimmed) throw new Error('supabaseUrl is required.');
  if (!/^https?:\/\//i.test(trimmed)) throw new Error('Invalid supabaseUrl: Must be a valid HTTP or HTTPS URL.');
  const base = new URL(trimmed.endsWith('/') ? trimmed : `${trimmed}/`);
  return {
    url: new URL('auth/v1', base).href,
    headers: {
      Authorization: `Bearer ${key}`,
      apikey: key,
      // What supabase-js sends, so server logs and rate limits see the same client.
      'X-Client-Info': 'supabase-js/2.119.0; runtime=react-native',
    },
    storageKey: `sb-${base.hostname.split('.')[0]}-auth-token`,
    storage: secureStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: 'implicit' as const,
  };
}

export const supabase = {
  auth: new AuthClient(authClientOptions(config.supabaseUrl, config.supabaseAnonKey || 'missing-anon-key')),
};

// Timers are suspended in the background, so only refresh while foregrounded.
AppState.addEventListener('change', (state) => {
  if (state === 'active') void supabase.auth.startAutoRefresh();
  else void supabase.auth.stopAutoRefresh();
});
