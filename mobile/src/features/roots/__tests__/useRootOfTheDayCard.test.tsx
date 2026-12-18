import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import { api } from '../../../api/client';
import { useReaderPosition } from '../../../state/readerPosition';
import { useRootOfTheDayCard } from '../useRootOfTheDayCard';

jest.mock('../../../api/dates', () => ({ ...jest.requireActual('../../../api/dates'), localDate: () => '2026-12-18' }));
jest.mock('../../../api/client', () => ({ ...jest.requireActual('../../../api/client'), api: jest.fn() }));
jest.mock('../../../api/supabase', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  useReaderPosition.setState({ lastReaderPath: '/reader/36?verse=4' });
  (api as jest.Mock).mockReset().mockReturnValue(new Promise(() => {}));
});
afterEach(() => client.clear());

it('leaves the card out, never loading, until the root is on the phone', async () => {
  const { result } = await renderHook(() => useRootOfTheDayCard(), { wrapper });
  expect(result.current).toEqual({ status: 'hidden' });
});

it("shows a saved root at once and fetches tomorrow's", async () => {
  client.setQueryData(['roots', 'day', 36, '2026-12-18'], { letters: 'كتب', meaning: ['write'], words: [] });
  const { result } = await renderHook(() => useRootOfTheDayCard(), { wrapper });
  expect(result.current).toMatchObject({ status: 'ready', letters: 'ك ت ب' });
  await waitFor(() =>
    expect((api as jest.Mock).mock.calls.map((c) => String(c[0]))).toContain('/v1/roots/of-the-day?date=2026-12-19&chapter=36'),
  );
});
