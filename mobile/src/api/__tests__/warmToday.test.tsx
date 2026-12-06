import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { api } from '../client';
import { batchTodayOnReturn, useWarmToday } from '../warmToday';
import { dailyPortionQuery, LIVE_STALE_MS } from '../queries';
import { forgetBatched } from '../batched';
import { useLearner } from '../../state/learner';
import { useAuth } from '../../state/auth';

jest.mock('../client', () => ({ ...jest.requireActual('../client'), api: jest.fn(() => new Promise(() => {})) }));

const paths = () => (api as jest.Mock).mock.calls.map(([p]) => String(p).split('?')[0]);

function setup(signedIn: boolean) {
  // No garbage-collection timers: one left running after unmount keeps Jest open for five minutes.
  const qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  return renderHook(({ s }: { s: boolean }) => useWarmToday(s), { wrapper, initialProps: { s: signedIn } });
}

beforeEach(() => {
  jest.clearAllMocks();
  useLearner.setState({ learnerId: null, lastActive: null });
  useAuth.getState().set('in');
});

describe('useWarmToday', () => {
  it("asks for the last learner's day alongside /v1/me", async () => {
    useLearner.setState({ lastActive: 'L1' });
    await setup(true);
    expect(paths()).toEqual(
      expect.arrayContaining([
        '/v1/me',
        '/v1/learners/L1/daily-portion',
        '/v1/learners/L1/reading/stats',
        '/v1/learners/L1/daily-portion/history',
        '/v1/learners/L1/hifz/due',
        '/v1/learners/L1/quran-lessons',
        '/v1/learners/L1/hifz/summary',
        '/v1/learners/L1/hifz',
      ]),
    );
  });

  it('asks for the account, their day and their hifz in one batch', async () => {
    useLearner.setState({ lastActive: 'L1' });
    await setup(true);
    const batch = (api as jest.Mock).mock.calls.find(([p]) => p === '/v1/batch');
    expect(batch?.[1]).toMatchObject({ method: 'POST' });
    const sent = (batch?.[1].body.paths as string[]).map((p) => p.split('?')[0]);
    expect(sent).toEqual([
      '/v1/me',
      '/v1/learners/L1/daily-portion',
      '/v1/learners/L1/reading/stats',
      '/v1/learners/L1/daily-portion/history',
      '/v1/learners/L1/hifz/due',
      '/v1/learners/L1/quran-lessons',
      '/v1/learners/L1/hifz/summary',
      '/v1/learners/L1/hifz',
    ]);
    expect(sent.length).toBeLessThanOrEqual(8); // the server's MAX_BATCH
  });

  it('asks for nothing about a learner when signed out', async () => {
    useLearner.setState({ lastActive: 'L1' });
    await setup(false);
    expect(paths().filter((p) => p.startsWith('/v1/learners/'))).toEqual([]);
  });

  it('asks for nothing about a learner when none is remembered', async () => {
    await setup(true);
    expect(paths().filter((p) => p.startsWith('/v1/learners/'))).toEqual([]);
  });
});

describe('batchTodayOnReturn', () => {
  const batches = () => (api as jest.Mock).mock.calls.filter(([p]) => p === '/v1/batch');
  const clientWithToday = (ageMs: number | null) => {
    const qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
    if (ageMs !== null) {
      qc.setQueryData(dailyPortionQuery('L1').queryKey, {} as never, { updatedAt: Date.now() - ageMs });
    }
    return qc;
  };
  afterEach(() => forgetBatched());

  it('asks for the whole of Today in one batch when the app returns after the data went stale', () => {
    useLearner.setState({ lastActive: 'L1' });
    batchTodayOnReturn(clientWithToday(LIVE_STALE_MS + 1000));
    expect(batches()).toHaveLength(1);
    expect(batches()[0][1].body.paths).toContain('/v1/learners/L1/daily-portion');
  });

  it('asks for nothing when the data is still fresh, so no refresh is coming', () => {
    useLearner.setState({ lastActive: 'L1' });
    batchTodayOnReturn(clientWithToday(1000));
    expect(api).not.toHaveBeenCalled();
  });

  it('asks for nothing when no one has been shown yet', () => {
    batchTodayOnReturn(clientWithToday(LIVE_STALE_MS + 1000));
    useLearner.setState({ lastActive: 'L1' });
    batchTodayOnReturn(clientWithToday(null));
    expect(api).not.toHaveBeenCalled();
  });
});
