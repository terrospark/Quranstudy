import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { api, ApiError } from '../client';
import { useVersesByPage, versesByPageQuery } from '../queries';
import { forgetPageIndex, writePage } from '../../quran/pageFiles';
import { useReaderSettings } from '../../features/reader/readerSettings';
import { disk } from '../../test-utils/memoryFileSystem';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-file-system', () => require('../../test-utils/memoryFileSystem'));
jest.mock('../client', () => ({ ...jest.requireActual('../client'), api: jest.fn() }));

const saved = [{ verseKey: '1:1' }];
let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
const before = useReaderSettings.getState().translationId;

beforeEach(async () => {
  disk.clear();
  forgetPageIndex();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  (api as jest.Mock).mockRejectedValue(new ApiError(0, 'offline', 'x'));
  await writePage(1, 20, saved);
  useReaderSettings.setState({ translationId: 32 });
});
afterEach(() => {
  client.clear();
  useReaderSettings.setState({ translationId: before });
});

describe('the translation was changed while offline', () => {
  it('still opens the Arabic of a page saved with the old one, and keeps it apart', async () => {
    const { result } = await renderHook(() => useVersesByPage(1, undefined, undefined, { arabicOnly: true }), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual(saved));
    expect(result.current.isError).toBe(false);
    expect(client.getQueryData(versesByPageQuery(1, 32).queryKey)).toBeUndefined();
  });

  it('gives a screen that shows the translation an error, not another translation', async () => {
    const { result } = await renderHook(() => useVersesByPage(1), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
  });
});
