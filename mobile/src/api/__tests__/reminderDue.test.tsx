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

function route(opts: { hifz?: number; reviews?: number; failDate?: string; byDate?: Record<string, [number, number]> } = {}) {
  apiMock.mockImplementation((path: string) => {
    if (opts.failDate && path.includes(`date=${opts.failDate}`)) return Promise.reject(new Error('boom'));
    const per = Object.entries(opts.byDate ?? {}).find(([d]) => path.includes(`date=${d}`))?.[1];
    if (path.includes('/hifz/due')) return Promise.resolve({ due: rows(per?.[0] ?? opts.hifz ?? 3) });
    if (path.includes('/reviews/due')) return Promise.resolve({ due: rows(per?.[1] ?? opts.reviews ?? 9) });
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

describe('malformed responses', () => {
  it('rejects when the Hifz body has no due array, so the hook reports null and never a fake 0', async () => {
    apiMock.mockImplementation((path: string) =>
      Promise.resolve(path.includes('/hifz/due') ? { error: 'x' } : { due: rows(2) }),
    );
    await expect(fetchDueCount('L1', '2026-12-05')).rejects.toThrow();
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
    const today = localDate();
    const tomorrow = localDate(new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() + 1));
    route({ byDate: { [today]: [3, 9], [tomorrow]: [1, 4] } });
    const { result } = await renderHook(() => useReminderDueCounts('L1', true), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.tomorrow).not.toBeNull());
    expect(result.current.today).toEqual({ total: 12, hifz: 3 });
    expect(result.current.tomorrow).toEqual({ total: 5, hifz: 1 });
  });

  it('returns null for a day whose request failed and never throws', async () => {
    const n = new Date();
    const tomorrow = localDate(new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1));
    route({ failDate: tomorrow });
    const { result } = await renderHook(() => useReminderDueCounts('L1', true), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.today).not.toBeNull());
    expect(result.current.tomorrow).toBeNull();
  });
});
