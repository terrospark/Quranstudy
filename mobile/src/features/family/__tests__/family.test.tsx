import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import FamilyAdd from '../../../../app/family/add';
import { ApiError } from '../../../api/client';
import { useTarget } from '../../../api/hifz';
import { useActiveLearnerId, useChapters, useMe, useDailyPortion } from '../../../api/queries';
import type { Me } from '../../../api/types';
import { usePlayer } from '../../../audio/player';
import { useLearner } from '../../../state/learner';
import { waitFor } from '../../../test-utils/waitFor';

const mockApi = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true), dismiss: jest.fn() },
}));
jest.mock('../../../api/client', () => ({
  ...jest.requireActual('../../../api/client'),
  api: (...a: unknown[]) => mockApi(...a),
}));
jest.mock('../../../api/queries', () => ({
  ...jest.requireActual('../../../api/queries'),
  useActiveLearnerId: jest.fn(),
  useChapters: jest.fn(),
  useMe: jest.fn(),
  useDailyPortion: jest.fn(),
}));
jest.mock('../../../api/hifz', () => ({
  ...jest.requireActual('../../../api/hifz'),
  useTarget: jest.fn(),
}));
jest.mock('../../../api/supabase', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const query = <T,>(over: Partial<{ data: T; error: Error | null }> = {}) => ({
  data: undefined,
  isLoading: false,
  error: null,
  refetch: jest.fn().mockResolvedValue(undefined),
  ...over,
});

const learner = (id: string, name: string, kind: string, level: Me['learners'][0]['level']) => ({
  id,
  kind,
  displayName: name,
  ageBand: kind === 'self' ? ('18_plus' as const) : ('under_13' as const),
  level,
  goal: 'memorize' as const,
  childMode: false,
  avatarKey: null,
});
const me: Me = {
  account: { id: 'a1', role: 'learner', displayName: 'Aisha' },
  learners: [learner('l1', 'Aisha', 'self', 'reads_fluently'), learner('l2', 'Yusuf', 'child', 'learning_letters')],
  consent: 'confirmed',
  email: 'aisha@example.com',
};

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
let qc: QueryClient;
const wrap = (ui: React.ReactNode) => (
  <QueryClientProvider client={qc}>
    <SafeAreaProvider initialMetrics={{ frame, insets }}>{ui}</SafeAreaProvider>
  </QueryClientProvider>
);

beforeEach(() => {
  jest.clearAllMocks();
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  (useMe as jest.Mock).mockReturnValue(query({ data: me }));
  (useActiveLearnerId as jest.Mock).mockReturnValue('l1');
  (useChapters as jest.Mock).mockReturnValue(query({ data: [] }));
  (useDailyPortion as jest.Mock).mockImplementation((id: string) =>
    query({ data: { streak: { current: id === 'l1' ? 5 : 2, longest: 9, graceAvailable: false, graceUsedOn: null } } }),
  );
  (useTarget as jest.Mock).mockImplementation((id: string) =>
    query({
      data:
        id === 'l1'
          ? {
              target: { scope: 'juz', juz: 30, fromChapter: null, toChapter: null, weeklyPace: null },
              progress: { total: 564, memorized: 3, thisWeek: 0, paceStatus: 'on_pace' },
            }
          : { target: null, progress: null },
    }),
  );
  useLearner.setState({ learnerId: null });
  usePlayer.setState({ playing: false });
});

function routeApi(consent: () => string, post?: () => unknown) {
  mockApi.mockImplementation(async (path: string, opts?: { method?: string }) => {
    if (path === '/v1/consent' && !opts?.method) return { status: consent() };
    if (path === '/v1/consent/request') return {};
    if (path === '/v1/learners' && opts?.method === 'POST') return post ? post() : { id: 'l3' };
    return {};
  });
}
const calls = (path: string) => mockApi.mock.calls.filter((c) => c[0] === path);

async function fill(name: string) {
  await fireEvent.changeText(screen.getByLabelText('Nickname'), name);
  await fireEvent.press(screen.getByRole('radio', { name: 'Under 13' }));
}
async function submit() {
  await fireEvent.press(screen.getByRole('button', { name: 'Add child' }));
}

describe('Add a child', () => {
  it('blocks an empty nickname and an unset age band', async () => {
    routeApi(() => 'confirmed');
    await render(wrap(<FamilyAdd />));
    await fireEvent.changeText(screen.getByLabelText('Nickname'), '   ');
    await submit();
    expect(screen.getByText('Enter a nickname, 1 to 30 characters.')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Nickname'), 'Maryam');
    await submit();
    expect(screen.getByText('Choose their age.')).toBeTruthy();
    expect(calls('/v1/learners')).toHaveLength(0);
  });

  it('posts and closes when consent is confirmed, then refetches me', async () => {
    routeApi(() => 'confirmed');
    const spy = jest.spyOn(qc, 'invalidateQueries');
    await render(wrap(<FamilyAdd />));
    await fill('  Maryam ');
    await submit();
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(calls('/v1/learners')[0][1]).toMatchObject({
      method: 'POST',
      body: { kind: 'child', nickname: 'Maryam', age_band: 'under_13', level: 'cannot_read', goal: 'learn_to_read' },
    });
    expect(spy).toHaveBeenCalledWith({ queryKey: ['me'] });
  });

  it('asks for email consent when none, and posts after Check again confirms', async () => {
    let status = 'none';
    routeApi(() => status);
    await render(wrap(<FamilyAdd />));
    await fill('Maryam');
    await submit();
    await waitFor(() =>
      expect(screen.getByText("We've emailed you a link to confirm. Open it, then come back.")).toBeTruthy(),
    );
    expect(calls('/v1/consent/request')).toHaveLength(1);
    expect(calls('/v1/learners')).toHaveLength(0);

    status = 'pending';
    await fireEvent.press(screen.getByRole('button', { name: 'Check again' }));
    await waitFor(() => expect(screen.getByText(/Not confirmed yet/)).toBeTruthy());
    expect(calls('/v1/learners')).toHaveLength(0);

    status = 'confirmed';
    await fireEvent.press(screen.getByRole('button', { name: 'Check again' }));
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(calls('/v1/learners')).toHaveLength(1);
  });

  it('falls into the consent step when the server answers consent_required', async () => {
    routeApi(
      () => 'confirmed',
      () => {
        throw new ApiError(403, 'consent_required', 'Parental consent is required.');
      },
    );
    await render(wrap(<FamilyAdd />));
    await fill('Maryam');
    await submit();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Check again' })).toBeTruthy());
    expect(router.back).not.toHaveBeenCalled();
  });

  it('shows a request failure instead of failing silently, and no emailed copy until a send works', async () => {
    let sendFails = true;
    mockApi.mockImplementation(async (path: string) => {
      if (path === '/v1/consent') return { status: 'none' };
      if (path === '/v1/consent/request' && !sendFails) return {};
      throw new ApiError(500, 'server', 'Could not send the email.');
    });
    await render(wrap(<FamilyAdd />));
    await fill('Maryam');
    await submit();
    await waitFor(() => expect(screen.getByText('Could not send the email.')).toBeTruthy());
    expect(screen.queryByText(/emailed you/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Check again' })).toBeNull();

    sendFails = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Send the email again' }));
    await waitFor(() =>
      expect(screen.getByText("We've emailed you a link to confirm. Open it, then come back.")).toBeTruthy(),
    );
    expect(screen.queryByText('Could not send the email.')).toBeNull();
    expect(screen.getByRole('button', { name: 'Check again' })).toBeTruthy();
  });

  it('posts once when Add child is pressed twice in the same frame', async () => {
    routeApi(() => 'confirmed');
    await render(wrap(<FamilyAdd />));
    await fill('Maryam');
    const button = screen.getByRole('button', { name: 'Add child' });
    await act(async () => {
      fireEvent.press(button);
      fireEvent.press(button);
    });
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(calls('/v1/learners')).toHaveLength(1);
  });

  it('shows an error, not the emailed copy, when the consent read fails', async () => {
    mockApi.mockImplementation(async (path: string) => {
      if (path === '/v1/consent') throw new ApiError(500, 'server', 'Consent unavailable');
      return {};
    });
    await render(wrap(<FamilyAdd />));
    await fill('Maryam');
    await submit();
    await waitFor(() => expect(screen.getByText('We could not check consent. Check your internet and try again.')).toBeTruthy());
    expect(screen.queryByText(/emailed you/)).toBeNull();
    expect(calls('/v1/consent/request')).toHaveLength(0);
    expect(calls('/v1/learners')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Add child' })).toBeTruthy();
  });

  it('does not send a new email when consent is already pending', async () => {
    routeApi(() => 'pending');
    await render(wrap(<FamilyAdd />));
    await fill('Maryam');
    await submit();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Check again' })).toBeTruthy());
    expect(calls('/v1/consent/request')).toHaveLength(0);
  });
});
