import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { api } from '../../../api/client';
import { useVerse, useVerseAlone } from '../useVerse';

jest.mock('../../../api/client', () => ({ api: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const verse = (key: string) => ({
  id: 1, verse_key: key, verse_number: Number(key.split(':')[1]), chapter_id: Number(key.split(':')[0]),
  page_number: 1, juz_number: 1, hizb_number: 1, words: [], translations: [],
});

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, wrapper };
}

beforeEach(() => (api as jest.Mock).mockReset());

describe('useVerseAlone, for an ayah shown on its own', () => {
  it('asks for just that ayah, not its whole surah', async () => {
    (api as jest.Mock).mockResolvedValue({ verse: verse('21:44') });
    const { wrapper } = setup();
    const { result } = await renderHook(() => useVerseAlone('21:44'), { wrapper });
    await waitFor(() => expect(result.current.verse?.verseKey).toBe('21:44'));
    const asked = (api as jest.Mock).mock.calls.map((call) => String(call[0]));
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain('/v1/content/verses/21:44');
  });

  it('uses the surah when it is already in memory, and asks for nothing', async () => {
    const { client, wrapper } = setup();
    client.setQueryData(['verses', 21, 20], [{ verseKey: '21:44' }]);
    const { result } = await renderHook(() => useVerseAlone('21:44'), { wrapper });
    expect(result.current.verse?.verseKey).toBe('21:44');
    expect(api).not.toHaveBeenCalled();
  });
});

describe('useVerse, for the word sheet and ayah actions', () => {
  it('asks for just that ayah when its surah is not in memory, not the surah page by page', async () => {
    (api as jest.Mock).mockResolvedValue({ verse: verse('2:255') });
    const { wrapper } = setup();
    const { result } = await renderHook(() => useVerse('2:255'), { wrapper });
    await waitFor(() => expect(result.current.verse?.verseKey).toBe('2:255'));
    const asked = (api as jest.Mock).mock.calls.map((call) => String(call[0]));
    expect(asked).toEqual([expect.stringContaining('/v1/content/verses/2:255')]);
  });

  it('reads the open surah when the reader already has it, and asks for nothing', async () => {
    const { client, wrapper } = setup();
    client.setQueryData(['verses', 2, 20], [{ verseKey: '2:255' }]);
    const { result } = await renderHook(() => useVerse('2:255'), { wrapper });
    expect(result.current.verse?.verseKey).toBe('2:255');
    expect(result.current.settled).toBe(true);
    expect(api).not.toHaveBeenCalled();
  });

  it('finds the ayah on a Mushaf page already on screen, and asks for nothing', async () => {
    const { client, wrapper } = setup();
    client.setQueryData(['verses-by-page', 326, 20], [{ verseKey: '21:44' }]);
    const { result } = await renderHook(() => useVerse('21:44'), { wrapper });
    expect(result.current.verse?.verseKey).toBe('21:44');
    expect(api).not.toHaveBeenCalled();
  });

  it('does not take an ayah from another print, whose pages can start in the middle of one', async () => {
    (api as jest.Mock).mockResolvedValue({ verse: verse('21:44') });
    const { client, wrapper } = setup();
    client.setQueryData(['verses-by-page', 326, 20, 6], [{ verseKey: '21:44' }]);
    const { result } = await renderHook(() => useVerse('21:44'), { wrapper });
    await waitFor(() => expect(result.current.settled).toBe(true));
    expect(api).toHaveBeenCalledTimes(1);
  });
});
