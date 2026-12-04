import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import { createElement, type ReactNode } from 'react';
import { api } from '../../../api/client';
import { waitFor } from '../../../test-utils/waitFor';
import type { AyahTally } from '../grade';
import { useSubmitTest } from '../useSubmitTest';

jest.mock('../../../api/client', () => ({
  api: jest.fn(),
  ApiError: jest.requireActual('../../../api/errors').ApiError,
}));
jest.mock('../../../api/supabase', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const apiMock = api as jest.Mock;
const TODAY = '2026-12-04';

type Row = { verse_key: string; status?: string; next_review_on: string | null };
let rows: Row[];
let hifzLoads: boolean;
let hifzFails: boolean;
let review: jest.Mock;
let qc: QueryClient;

const tally = (verseKey: string, over: Partial<AyahTally> = {}): AyahTally => ({
  verseKey,
  words: 5,
  missed: 0,
  hinted: 0,
  ...over,
});
const requestIds = () => review.mock.calls.map(([path, opts]) => [path as string, (opts as { body: { request_id: string } }).body.request_id]);
const posted = () =>
  review.mock.calls.map(([path, opts]) => [
    (path as string).replace(/^.*hifz\//, '').replace('/review', ''),
    (opts as { body: { result: string } }).body.result,
  ]);

function routes(path: string, opts?: { method?: string }) {
  if (path.includes('/review')) return review(path, opts);
  if (path.endsWith('/hifz')) {
    if (hifzFails) return Promise.reject(new Error('offline'));
    return hifzLoads
      ? Promise.resolve({ ayahs: rows.map((r) => ({ chapter: 67, juz: 29, ...r })) })
      : new Promise(() => {});
  }
  return Promise.reject(new Error(`unexpected ${path}`));
}

const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(QueryClientProvider, { client: qc }, children);

const setup = (initial: AyahTally[] | null) =>
  renderHook(({ t }: { t: AyahTally[] | null }) => useSubmitTest('l1', t, TODAY), {
    wrapper,
    initialProps: { t: initial },
  });

beforeEach(() => {
  jest.clearAllMocks();
  rows = [];
  hifzLoads = true;
  hifzFails = false;
  review = jest.fn().mockResolvedValue({});
  apiMock.mockReset();
  apiMock.mockImplementation(routes);
  qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } },
  });
});
afterEach(() => qc.clear());

it('posts hard for a missed Memorized ayah', async () => {
  rows = [{ verse_key: '67:1', status: 'memorized', next_review_on: '2027-01-01' }];
  const { result } = await setup([tally('67:1', { missed: 2 })]);
  await waitFor(() => expect(result.current.status).toBe('saved'));
  expect(posted()).toEqual([['67:1', 'hard']]);
  expect(result.current.sent).toEqual({ '67:1': 'hard' });
});

it('posts good only for a due ayah', async () => {
  rows = [
    { verse_key: '67:1', status: 'memorized', next_review_on: TODAY },
    { verse_key: '67:2', status: 'memorized', next_review_on: '2026-12-05' },
    { verse_key: '67:3', status: 'memorized', next_review_on: '2026-11-01T00:00:00.000Z' },
  ];
  const { result } = await setup([tally('67:1'), tally('67:2'), tally('67:3')]);
  await waitFor(() => expect(result.current.status).toBe('saved'));
  expect(posted()).toEqual([
    ['67:1', 'good'],
    ['67:3', 'good'],
  ]);
  expect(result.current.sent).toEqual({ '67:1': 'good', '67:3': 'good' });
});

it('posts nothing for a Learning ayah, a New ayah or one missing from the list', async () => {
  rows = [
    { verse_key: '67:1', status: 'learning', next_review_on: null },
    { verse_key: '67:2', status: 'new', next_review_on: null },
  ];
  const { result } = await setup([tally('67:1', { missed: 1 }), tally('67:2'), tally('67:3', { hinted: 1 })]);
  await waitFor(() => expect(result.current.status).toBe('saved'));
  expect(review).not.toHaveBeenCalled();
  expect(result.current.sent).toEqual({});
});

it('posts each ayah once even if rerendered with equal tallies', async () => {
  rows = [
    { verse_key: '67:1', status: 'memorized', next_review_on: TODAY },
    { verse_key: '67:2', status: 'memorized', next_review_on: TODAY },
  ];
  const { result, rerender } = await setup([tally('67:1'), tally('67:2', { hinted: 1 })]);
  await waitFor(() => expect(result.current.status).toBe('saved'));
  // A new array with the same content, and a refetch of the Hifz list after the posts.
  await rerender({ t: [tally('67:1'), tally('67:2', { hinted: 1 })] });
  await act(async () => {
    await qc.refetchQueries({ queryKey: ['hifz', 'l1'] });
  });
  expect(posted()).toEqual([
    ['67:1', 'good'],
    ['67:2', 'hard'],
  ]);
});

it('posts one ayah at a time, in order', async () => {
  rows = [
    { verse_key: '67:1', status: 'memorized', next_review_on: TODAY },
    { verse_key: '67:2', status: 'memorized', next_review_on: TODAY },
  ];
  let release!: () => void;
  review.mockImplementationOnce(() => new Promise<void>((r) => (release = r)));
  const { result } = await setup([tally('67:1'), tally('67:2')]);
  await waitFor(() => expect(review).toHaveBeenCalledTimes(1));
  expect(result.current.status).toBe('saving');
  await act(async () => {});
  expect(review).toHaveBeenCalledTimes(1);
  await act(async () => release());
  await waitFor(() => expect(result.current.status).toBe('saved'));
  expect(posted().map((p) => p[0])).toEqual(['67:1', '67:2']);
});

it('a failed post can be retried with the same result', async () => {
  rows = [
    { verse_key: '67:1', status: 'memorized', next_review_on: TODAY },
    { verse_key: '67:2', status: 'memorized', next_review_on: TODAY },
    { verse_key: '67:3', status: 'memorized', next_review_on: TODAY },
  ];
  review.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('network'));
  const { result } = await setup([tally('67:1'), tally('67:2', { hinted: 1 }), tally('67:3')]);
  await waitFor(() => expect(result.current.status).toBe('failed'));
  expect(posted()).toEqual([
    ['67:1', 'good'],
    ['67:2', 'hard'],
  ]);
  expect(result.current.sent).toEqual({ '67:1': 'good' });

  // The Hifz list changes under the retry (67:2 is no longer due); the first result still stands.
  rows = rows.map((r) => (r.verse_key === '67:2' ? { ...r, next_review_on: '2027-02-01' } : r));
  await act(async () => result.current.retry());
  await waitFor(() => expect(result.current.status).toBe('saved'));
  expect(posted()).toEqual([
    ['67:1', 'good'],
    ['67:2', 'hard'],
    ['67:2', 'hard'],
    ['67:3', 'good'],
  ]);
  expect(result.current.sent).toEqual({ '67:1': 'good', '67:2': 'hard', '67:3': 'good' });
});

it('waits for the Hifz list before posting', async () => {
  rows = [{ verse_key: '67:1', status: 'memorized', next_review_on: TODAY }];
  hifzLoads = false;
  const { result } = await setup([tally('67:1')]);
  await act(async () => {});
  expect(result.current.status).toBe('idle');
  expect(review).not.toHaveBeenCalled();
});

it('does nothing until the test has tallies', async () => {
  rows = [{ verse_key: '67:1', status: 'memorized', next_review_on: TODAY }];
  const { result, rerender } = await setup(null);
  await waitFor(() => expect(apiMock).toHaveBeenCalled());
  await act(async () => {});
  expect(result.current.status).toBe('idle');
  await rerender({ t: [tally('67:1')] });
  await waitFor(() => expect(result.current.status).toBe('saved'));
  expect(posted()).toEqual([['67:1', 'good']]);
});

it('stops the old save when the tallies change, and posts the new test once', async () => {
  rows = ['67:1', '67:2', '67:3'].map((k) => ({ verse_key: k, status: 'memorized', next_review_on: TODAY }));
  let release!: () => void;
  review.mockImplementationOnce(() => new Promise<void>((r) => (release = r)));
  const { result, rerender } = await setup([tally('67:1'), tally('67:2')]);
  await waitFor(() => expect(review).toHaveBeenCalledTimes(1));
  await rerender({ t: [tally('67:3')] });
  await act(async () => release());
  await waitFor(() => expect(result.current.status).toBe('saved'));
  await act(async () => {});
  expect(posted()).toEqual([
    ['67:1', 'good'],
    ['67:3', 'good'],
  ]);
  expect(result.current.sent).toEqual({ '67:3': 'good' });
});

it('retry asks for the Hifz list again when it could not be loaded', async () => {
  rows = [{ verse_key: '67:1', status: 'memorized', next_review_on: TODAY }];
  hifzFails = true;
  const { result } = await setup([tally('67:1', { missed: 1 })]);
  await waitFor(() => expect(result.current.status).toBe('failed'));
  expect(review).not.toHaveBeenCalled();
  hifzFails = false;
  await act(async () => result.current.retry());
  await waitFor(() => expect(result.current.status).toBe('saved'));
  expect(posted()).toEqual([['67:1', 'hard']]);
});

it('re-sends a failed ayah with the same request_id, and gives each ayah its own', async () => {
  rows = ['67:1', '67:2', '67:3'].map((k) => ({ verse_key: k, status: 'memorized', next_review_on: TODAY }));
  review.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('network'));
  const { result } = await setup([tally('67:1'), tally('67:2'), tally('67:3')]);
  await waitFor(() => expect(result.current.status).toBe('failed'));
  await act(async () => result.current.retry());
  await waitFor(() => expect(result.current.status).toBe('saved'));
  const ids = requestIds();
  expect(ids.map(([p]) => p.replace(/^.*hifz\//, '').replace('/review', ''))).toEqual(['67:1', '67:2', '67:2', '67:3']);
  expect(ids[2][1]).toBe(ids[1][1]);
  expect(new Set(ids.map(([, id]) => id)).size).toBe(3);
});
