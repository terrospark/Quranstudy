import { readStoredSession } from '../storedSession';
import { secureStorage, supabase } from '../supabase';

const mockStore = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => void mockStore.set(k, v)),
  deleteItemAsync: jest.fn(async (k: string) => void mockStore.delete(k)),
}));

beforeEach(() => mockStore.clear());

const key = () => supabase.auth['storageKey'];

describe('readStoredSession', () => {
  it('reads the session auth-js saved, expired or not, without the network', async () => {
    const saved = { access_token: 'a', refresh_token: 'r', expires_at: 1, user: { id: 'u1' } };
    await secureStorage.setItem(key(), JSON.stringify(saved));
    expect(await readStoredSession()).toEqual(saved);
  });

  it('is null when nobody is signed in, or the saved value is broken', async () => {
    expect(await readStoredSession()).toBeNull();
    await secureStorage.setItem(key(), '{not json');
    expect(await readStoredSession()).toBeNull();
    await secureStorage.setItem(key(), JSON.stringify({ access_token: 'a', user: { id: 'u1' } }));
    expect(await readStoredSession()).toBeNull();
  });
});
