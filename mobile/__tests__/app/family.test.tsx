import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Family from '../../app/family/index';
import { useTarget } from '../../src/api/hifz';
import { useActiveLearnerId, useChapters, useMe, useDailyPortion } from '../../src/api/queries';
import type { Me } from '../../src/api/types';
import { usePlayer } from '../../src/audio/player';
import { haptics } from '../../src/haptics';
import { useLearner } from '../../src/state/learner';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true), dismiss: jest.fn() },
}));
jest.mock('../../src/api/queries', () => ({
  ...jest.requireActual('../../src/api/queries'),
  useActiveLearnerId: jest.fn(),
  useChapters: jest.fn(),
  useMe: jest.fn(),
  useDailyPortion: jest.fn(),
}));
jest.mock('../../src/api/hifz', () => ({
  ...jest.requireActual('../../src/api/hifz'),
  useTarget: jest.fn(),
}));
jest.mock('../../src/api/supabase', () => ({}));
jest.mock('../../src/haptics', () => ({ haptics: { select: jest.fn(), complete: jest.fn() } }));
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

describe('Family tab', () => {
  it('shows a card per learner with stage, streak and target', async () => {
    await render(wrap(<Family />));
    expect(screen.getByText('Aisha')).toBeTruthy();
    expect(screen.getByText('Yusuf')).toBeTruthy();
    expect(screen.getByText('Reading fluently')).toBeTruthy();
    expect(screen.getByText('Learning letters')).toBeTruthy();
    expect(screen.getByText('5 days flowing')).toBeTruthy();
    expect(screen.getByText('2 days flowing')).toBeTruthy();
    expect(screen.getByText('Juz 30 · 3 of 564 ayat')).toBeTruthy();
    expect(screen.getByText('Quranic Arabic Lessons')).toBeTruthy();
  });

  it('switches the learner and stops a playing player', async () => {
    const stop = jest.fn();
    usePlayer.setState({ playing: true, stop });
    await render(wrap(<Family />));
    await fireEvent.press(screen.getByRole('button', { name: 'Yusuf' }));
    expect(useLearner.getState().learnerId).toBe('l2');
    expect(stop).toHaveBeenCalled();
  });

  it('opens a profile page from the chevron', async () => {
    await render(wrap(<Family />));
    await fireEvent.press(screen.getByRole('button', { name: 'Open Yusuf' }));
    expect(router.push).toHaveBeenCalledWith('/family/l2');
  });

  it('opens the add sheet', async () => {
    await render(wrap(<Family />));
    await fireEvent.press(screen.getByRole('button', { name: 'Add family profile' }));
    expect(router.push).toHaveBeenCalledWith('/family/add');
  });

  it('offers no way to add a family profile to an account without a child', async () => {
    (useMe as jest.Mock).mockReturnValue(query({ data: { ...me, learners: [me.learners[0]] } }));
    await render(wrap(<Family />));
    expect(screen.getByText('Aisha')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add family profile' })).toBeNull();
  });

  it('lets an account with no profile at all add its first one', async () => {
    (useMe as jest.Mock).mockReturnValue(query({ data: { account: { ...me.account, role: 'parent' }, learners: [] } }));
    await render(wrap(<Family />));
    await fireEvent.press(screen.getByRole('button', { name: 'Add family profile' }));
    expect(router.push).toHaveBeenCalledWith('/family/add');
  });

  it('shows an error with retry when the profiles fail', async () => {
    const m = query({ error: new Error('Offline') });
    (useMe as jest.Mock).mockReturnValue(m);
    await render(wrap(<Family />));
    expect(screen.getByText('Offline')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(m.refetch).toHaveBeenCalled();
  });

  it('does nothing when the active card is tapped', async () => {
    const stop = jest.fn();
    usePlayer.setState({ playing: true, stop });
    useLearner.setState({ learnerId: 'l1' });
    await render(wrap(<Family />));
    await fireEvent.press(screen.getByRole('button', { name: 'Aisha, active' }));
    expect(useLearner.getState().learnerId).toBe('l1');
    expect(stop).not.toHaveBeenCalled();
    expect(haptics.select).not.toHaveBeenCalled();
  });

  it('stops a paused surah too, so the mini player does not cross profiles', async () => {
    const stop = jest.fn();
    usePlayer.setState({ chapter: 2, playing: false, stop });
    await render(wrap(<Family />));
    await fireEvent.press(screen.getByRole('button', { name: 'Yusuf' }));
    expect(useLearner.getState().learnerId).toBe('l2');
    expect(stop).toHaveBeenCalled();
  });

  it('does not stop a player with nothing loaded', async () => {
    const stop = jest.fn();
    usePlayer.setState({ chapter: null, playing: false, stop });
    await render(wrap(<Family />));
    await fireEvent.press(screen.getByRole('button', { name: 'Yusuf' }));
    expect(useLearner.getState().learnerId).toBe('l2');
    expect(stop).not.toHaveBeenCalled();
  });

  it('keeps the cached list when a background refetch fails', async () => {
    (useMe as jest.Mock).mockReturnValue(query({ data: me, error: new Error('Offline') }));
    await render(wrap(<Family />));
    expect(screen.getByText('Yusuf')).toBeTruthy();
    expect(screen.queryByText('Offline')).toBeNull();
  });
});
