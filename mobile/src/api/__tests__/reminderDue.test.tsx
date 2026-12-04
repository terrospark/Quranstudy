import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { waitFor } from '../../test-utils/waitFor';
import { api } from '../client';
import { localDate } from '../dates';
import { fetchDueCount, useReminderDueCounts } from '../reminderDue';

jest.mock('../client', () => ({ api: jest.fn() }));

const apiMock = api as jest.Mock;
const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ lemma: `w${i}`, item_type: 'word', due_on: '2026-12-05' }));

function route(opts: { hifz?: number; reviews?: number; failDate?: string } = {}) {
  apiMock.mockImplementation((path: string) => {
    if (opts.failDate && path.includes(`date=${opts.failDate}`)) return Promise.reject(new Error('boom'));
    if (path.includes('/hifz/due')) return Promise.resolve({ due: rows(opts.hifz ?? 3) });
    if (path.includes('/reviews/due')) return Promise.resolve({ due: rows(opts.reviews ?? 9) });
    return Promise.reject(new Error(`unexpected ${path}`));
  });
}

let qc: QueryClient;
function wrapper() {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const client = qc;
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return Wrapper;
}

beforeEach(() => apiMock.mockReset());
afterEach(() => qc?.clear());

describe('fetchDueCount', () => {
  it('adds Hifz and FSRS due and keeps the Hifz part', async () => {
    route();
    await expect(fetchDueCount('L1', '2026-12-05')).resolves.toEqual({ total: 12, hifz: 3 });
  });

  it('puts the date on both requests', async () => {
    route();
    await fetchDueCount('L1', '2026-12-05');
    const paths = apiMock.mock.calls.map((c) => c[0] as string);
    const hifz = paths.find((p) => p.includes('/v1/learners/L1/hifz/due'));
    const reviews = paths.find((p) => p.includes('/v1/learners/L1/reviews/due'));
    expect(hifz).toContain('date=2026-12-05');
    expect(reviews).toContain('date=2026-12-05');
    expect(reviews).toContain('limit=100');
    expect(reviews).toContain('include=grammar_item');
  });
});

describe('useReminderDueCounts', () => {
  it('makes no calls when disabled', async () => {
    route();
    const { result } = await renderHook(() => useReminderDueCounts('L1', false), { wrapper: wrapper() });
    await new Promise((r) => setTimeout(r, 20));
    expect(apiMock).not.toHaveBeenCalled();
    expect(result.current).toEqual({ today: null, tomorrow: null });
  });

  it('returns counts for today and tomorrow', async () => {
    route();
    const { result } = await renderHook(() => useReminderDueCounts('L1', true), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.tomorrow).not.toBeNull());
    expect(result.current.today).toEqual({ total: 12, hifz: 3 });
    const tomorrow = localDate(new Date(Date.now() + 86_400_000));
    expect(apiMock.mock.calls.some((c) => (c[0] as string).includes(`date=${tomorrow}`))).toBe(true);
  });

  it('returns null for a day whose request failed and never throws', async () => {
    const tomorrow = localDate(new Date(Date.now() + 86_400_000));
    route({ failDate: tomorrow });
    const { result } = await renderHook(() => useReminderDueCounts('L1', true), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.today).not.toBeNull());
    expect(result.current.tomorrow).toBeNull();
  });
});
