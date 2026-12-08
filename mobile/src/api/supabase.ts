import { AuthClient } from '@supabase/auth-js';
import * as SecureStore from 'expo-secure-store';
import { AppState } from 'react-native';
import { config } from '../config';

// SecureStore rejects values over ~2 KB and a Supabase session can exceed that,
// so each value is split across `<key>.0`, `<key>.1`, ... with a `<key>.n` count.
const CHUNK_BYTES = 1800;

/** Splits on UTF-8 byte size, never inside a code point. */
export function splitByBytes(value: string, maxBytes = CHUNK_BYTES): string[] {
  const chunks: string[] = [];
  let current = '';
  let bytes = 0;
  for (const ch of value) {
    const cp = ch.codePointAt(0) ?? 0;
    const size = cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
    if (bytes + size > maxBytes) {
      chunks.push(current);
      current = '';
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  chunks.push(current);
  return chunks;
}

export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    const count = await SecureStore.getItemAsync(`${key}.n`);
    if (count === null) return null;
    const parts: string[] = [];
    for (let i = 0; i < Number(count); i++) {
      const part = await SecureStore.getItemAsync(`${key}.${i}`);
      if (part === null) return null; // torn write: treat as signed out
      parts.push(part);
    }
    return parts.join('');
  },
  async setItem(key: string, value: string): Promise<void> {
    const previous = Number((await SecureStore.getItemAsync(`${key}.n`)) ?? 0);
    const chunks = splitByBytes(value);
    const count = chunks.length;
    for (let i = 0; i < count; i++) await SecureStore.setItemAsync(`${key}.${i}`, chunks[i]);
    await SecureStore.setItemAsync(`${key}.n`, String(count));
    for (let i = count; i < previous; i++) await SecureStore.deleteItemAsync(`${key}.${i}`);
  },
  async removeItem(key: string): Promise<void> {
    const previous = Number((await SecureStore.getItemAsync(`${key}.n`)) ?? 0);
    for (let i = 0; i < previous; i++) await SecureStore.deleteItemAsync(`${key}.${i}`);
    await SecureStore.deleteItemAsync(`${key}.n`);
  },
};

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
