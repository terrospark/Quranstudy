import { sessionMode } from '../platform/webPolicy';

/**
 * Where the Supabase session lives in a browser: sessionStorage by default (closing the tab signs
 * out), localStorage only when "Keep me signed in on this device" was ticked. No chunking: Web
 * Storage holds megabytes. The native copy (keychain) is authStorage.ts.
 */
function store(): Storage | null {
  try {
    return sessionMode() === 'device' ? localStorage : sessionStorage;
  } catch {
    return null;
  }
}

export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    return store()?.getItem(key) ?? null;
  },
  async setItem(key: string, value: string): Promise<void> {
    store()?.setItem(key, value);
  },
  async removeItem(key: string): Promise<void> {
    // Both stores, so a session saved under the other choice can never outlive a sign-out.
    try {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    } catch {
      // storage blocked
    }
  },
};
