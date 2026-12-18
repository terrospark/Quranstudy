import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import { api } from '../../../api/client';
import { dateAfter, reflectionOn } from '../../../api/reflectionOfDay';
import type { Verse } from '../../../api/types';
import { useReaderSettings } from '../../reader/readerSettings';
import { useReflectionText } from '../useReflectionText';

const TODAY = '2026-12-18';
jest.mock('../../../api/dates', () => ({ ...jest.requireActual('../../../api/dates'), localDate: () => '2026-12-18' }));
jest.mock('../../../api/client', () => ({ ...jest.requireActual('../../../api/client'), api: jest.fn() }));
jest.mock('../../../api/supabase', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Opaque fixture text: the hook passes it through untouched.
const verse = (n: number, text = `ayah ${n}`, meaning = `meaning ${n}`): Verse =>
  ({ id: n, verseKey: `94:${n}`, verseNumber: n, textUthmani: text, words: [], translations: [{ text: meaning }] }) as unknown as Verse;

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
const render = () => renderHook(() => useReflectionText(), { wrapper });

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  useReaderSettings.setState({ translationId: 20 });
  // Offline by default: no request ever answers.
  (api as jest.Mock).mockReset().mockReturnValue(new Promise(() => {}));
});
afterEach(() => client.clear());

it("knows today's reflection with no request: the phone works it out", async () => {
  expect(reflectionOn(TODAY)).toEqual({ from: '94:5', to: '94:6' });
  await render();
  expect(client.getQueryData(['reflection', TODAY])).toEqual({ from: '94:5', to: '94:6' });
});

it('leaves the card out, never loading, while its ayahs are not on the phone', async () => {
  const { result } = await render();
  expect(result.current).toEqual({ status: 'hidden' });
});

it('shows the saved ayahs at once', async () => {
  client.setQueryData(['verse-range', 94, 5, 6, 20], [verse(5), verse(6)]);
  const { result } = await render();
  expect(result.current).toMatchObject({ status: 'ready', arabic: 'ayah 5 ayah 6', translation: 'meaning 5 meaning 6' });
  expect((result.current as { credit: string }).credit).toMatch(/94:5–6$/);
});

it('takes the ayahs from the surah already open in the reader', async () => {
  client.setQueryData(['verses', 94, 20], [1, 2, 3, 4, 5, 6, 7, 8].map((n) => verse(n)));
  const { result } = await render();
  expect(result.current).toMatchObject({ status: 'ready', arabic: 'ayah 5 ayah 6' });
});

it('keeps the old translation on screen until the new one arrives', async () => {
  client.setQueryData(['verse-range', 94, 5, 6, 20], [verse(5, 'a5', 'old 5'), verse(6, 'a6', 'old 6')]);
  useReaderSettings.setState({ translationId: 85 });
  const { result } = await render();
  expect(result.current).toMatchObject({ status: 'ready', translation: 'old 5 old 6' });
});

it("fetches the next days' ayahs once today's are here", async () => {
  (api as jest.Mock).mockResolvedValue({ verses: [], pagination: { current_page: 1, next_page: null, total_pages: 1, total_records: 0 } });
  client.setQueryData(['verse-range', 94, 5, 6, 20], [verse(5), verse(6)]);
  await render();
  const paths = () => (api as jest.Mock).mock.calls.map((c) => String(c[0]));
  for (const d of [1, 2]) {
    const r = reflectionOn(dateAfter(TODAY, d))!;
    const chapter = r.from.split(':')[0];
    await waitFor(() => expect(paths().some((p) => p.includes(`/chapters/${chapter}/verses`))).toBe(true));
  }
});

it('is empty when the reflection is not one surah range', async () => {
  client.setQueryData(['reflection', TODAY], { from: '2:286', to: '3:1' });
  const { result } = await render();
  expect(result.current).toEqual({ status: 'empty' });
});

it('shows a failure only when there is nothing to show', async () => {
  (api as jest.Mock).mockRejectedValue(new Error('offline'));
  const { result } = await render();
  await waitFor(() => expect(result.current.status).toBe('error'));
});
