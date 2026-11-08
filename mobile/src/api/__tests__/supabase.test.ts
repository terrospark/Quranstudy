import { secureStorage, splitByBytes } from '../supabase';

const byteLength = (v: string) => new TextEncoder().encode(v).length;
const mockStore = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => {
    if (byteLength(v) > 2048) throw new Error('Value too large');
    mockStore.set(k, v);
  }),
  deleteItemAsync: jest.fn(async (k: string) => {
    mockStore.delete(k);
  }),
}));

beforeEach(() => mockStore.clear());

describe('secureStorage', () => {
  it('round-trips a 5 KB value across chunks', async () => {
    const value = 'abcdefghij'.repeat(520);
    await secureStorage.setItem('k', value);
    expect(mockStore.size).toBeGreaterThan(2);
    expect(await secureStorage.getItem('k')).toBe(value);
  });

  it('round-trips multi-byte text with every chunk under 2 KB', async () => {
    const value = 'سلام😀€'.repeat(800);
    await secureStorage.setItem('k', value);
    expect(await secureStorage.getItem('k')).toBe(value);
    for (const c of splitByBytes(value)) expect(byteLength(c)).toBeLessThanOrEqual(1800);
  });

  it('removes stale chunks when a value shrinks', async () => {
    await secureStorage.setItem('k', 'x'.repeat(5000));
    await secureStorage.setItem('k', 'short');
    expect(await secureStorage.getItem('k')).toBe('short');
    expect([...mockStore.keys()].sort()).toEqual(['k.0', 'k.n']);
  });

  it('removeItem clears every chunk', async () => {
    await secureStorage.setItem('k', 'x'.repeat(5000));
    await secureStorage.removeItem('k');
    expect(mockStore.size).toBe(0);
    expect(await secureStorage.getItem('k')).toBeNull();
  });
});
