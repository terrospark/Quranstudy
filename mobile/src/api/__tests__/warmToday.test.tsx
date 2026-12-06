import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { api } from '../client';
import { useWarmToday } from '../warmToday';
import { useLearner } from '../../state/learner';
import { useAuth } from '../../state/auth';

jest.mock('../client', () => ({ ...jest.requireActual('../client'), api: jest.fn(() => new Promise(() => {})) }));

const paths = () => (api as jest.Mock).mock.calls.map(([p]) => String(p).split('?')[0]);

const clients: QueryClient[] = [];

function setup(signedIn: boolean) {
  const qc = new QueryClient();
  clients.push(qc);
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  return renderHook(({ s }: { s: boolean }) => useWarmToday(s), { wrapper, initialProps: { s: signedIn } });
}

beforeEach(() => {
  jest.clearAllMocks();
  useLearner.setState({ learnerId: null, lastActive: null });
  useAuth.getState().set('in');
});

// Their garbage-collection timers would keep Jest running after the tests.
afterEach(() => {
  for (const qc of clients.splice(0)) qc.clear();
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
      ]),
    );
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
