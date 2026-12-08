/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * The app builds @supabase/auth-js's client alone instead of the full supabase-js client. A saved
 * session is only found again if the storage key, auth URL and headers match what supabase-js would
 * have used, so this compares the two directly. If supabase-js is upgraded and this fails, update
 * authClientOptions in ../supabase.ts to match before shipping.
 */
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));
jest.mock('../../config', () => ({ config: { supabaseUrl: 'https://abcdefghijklmnop.supabase.co', supabaseAnonKey: 'anon' } }));

type Inspectable = {
  storageKey: string;
  url: string;
  headers: Record<string, string>;
  flowType: string;
  autoRefreshToken: boolean;
  persistSession: boolean;
  detectSessionInUrl: boolean;
};

const URLS = ['https://abcdefghijklmnop.supabase.co', 'http://192.168.68.120:54321', 'https://auth.example.org/'];

describe('auth client parity with supabase-js', () => {
  const product = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  beforeAll(() => {
    // supabase-js reads the runtime when it loads; the app runs under React Native.
    Object.defineProperty(globalThis, 'navigator', { value: { product: 'ReactNative' }, configurable: true });
  });
  afterAll(() => {
    if (product) Object.defineProperty(globalThis, 'navigator', product);
  });

  it.each(URLS)('uses the same storage key, URL, headers and flow as supabase-js for %s', async (url) => {
    let full: Inspectable | undefined;
    let mine: Inspectable | undefined;
    let stop: (() => Promise<void>)[] = [];
    jest.isolateModules(() => {
      const { createClient } = require('@supabase/supabase-js') as typeof import('@supabase/supabase-js');
      const { AuthClient } = require('@supabase/auth-js') as typeof import('@supabase/auth-js');
      const { authClientOptions, secureStorage } = require('../supabase') as typeof import('../supabase');
      const client = createClient(url, 'anon', {
        auth: { storage: secureStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
      });
      full = client.auth as unknown as Inspectable;
      mine = new AuthClient(authClientOptions(url, 'anon')) as unknown as Inspectable;
      const own = mine as unknown as InstanceType<typeof AuthClient>;
      stop = [() => client.auth.stopAutoRefresh(), () => own.stopAutoRefresh()];
    });
    await Promise.all(stop.map((f) => f()));
    for (const field of ['storageKey', 'url', 'flowType', 'autoRefreshToken', 'persistSession', 'detectSessionInUrl'] as const) {
      expect([field, mine![field]]).toEqual([field, full![field]]);
    }
    expect(mine!.headers).toEqual(full!.headers);
    expect(mine!.storageKey).toMatch(/^sb-.+-auth-token$/);
  });

  it('rejects a URL that is not http(s), as supabase-js does', () => {
    const { authClientOptions } = require('../supabase') as typeof import('../supabase');
    expect(() => authClientOptions('', 'anon')).toThrow('supabaseUrl is required.');
    expect(() => authClientOptions('ftp://x', 'anon')).toThrow('Invalid supabaseUrl');
  });
});
