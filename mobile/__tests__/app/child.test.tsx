import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert, type AlertButton } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Child from '../../app/family/[id]';
import Target from '../../app/family/target';
import { ApiError } from '../../src/api/client';
import { useActiveLearnerId, useChapters, useMe, useWird } from '../../src/api/queries';
import type { Me } from '../../src/api/types';
import { usePlayer } from '../../src/audio/player';
import { haptics } from '../../src/haptics';
import { useLearner } from '../../src/state/learner';
import { waitFor } from '../../src/test-utils/waitFor';

const mockApi = jest.fn();
let mockParams: { id?: string } = { id: 'l2' };
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true), dismiss: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));
jest.mock('../../src/api/client', () => ({
  ...jest.requireActual('../../src/api/client'),
  api: (...a: unknown[]) => mockApi(...a),
}));
jest.mock('../../src/api/queries', () => ({
  ...jest.requireActual('../../src/api/queries'),
  useActiveLearnerId: jest.fn(),
  useChapters: jest.fn(),
  useMe: jest.fn(),
  useWird: jest.fn(),
}));
jest.mock('../../src/api/supabase', () => ({}));
jest.mock('../../src/haptics', () => ({
  haptics: { select: jest.fn(), tick: jest.fn(), complete: jest.fn(), warn: jest.fn() },
}));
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

const SETTINGS = { unit: 'ayahs', amount: 5, reminderTime: '06:00', timezone: 'Asia/Dubai' };
let targetResponse: unknown;

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { id: 'l2' };
  targetResponse = { target: null };
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  (useMe as jest.Mock).mockReturnValue(query({ data: me }));
  (useActiveLearnerId as jest.Mock).mockReturnValue('l1');
  (useChapters as jest.Mock).mockReturnValue(
    query({ data: [{ id: 67, nameSimple: 'Al-Mulk' }, { id: 114, nameSimple: 'An-Nas' }] }),
  );
  (useWird as jest.Mock).mockReturnValue(
    query({
      data: { settings: SETTINGS, streak: { current: 3, longest: 8, graceAvailable: false, graceUsedOn: null } },
    }),
  );
  mockApi.mockImplementation(async (path: string, opts?: { method?: string }) => {
    if (path.includes('/wird/history')) return { days: [{ date: '2026-11-09', completed: true }] };
    if (path.endsWith('/hifz/target') && !opts?.method) return targetResponse;
    return {};
  });
  useLearner.setState({ learnerId: null });
});

const writes = (method?: string) =>
  mockApi.mock.calls.filter((c) => c[1]?.method && (!method || c[1].method === method));
const confirmAlert = () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  return alert;
};
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

describe('Child page', () => {
  it('shows the profile, streak and history dots', async () => {
    await render(wrap(<Child />));
    expect(screen.getAllByText('Yusuf').length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.getAllByTestId(/^day-/)).toHaveLength(14));
    expect(screen.getAllByTestId('day-done')).toHaveLength(1);
    expect(screen.getByText('3 days flowing · Longest: 8')).toBeTruthy();
    expect(screen.getByText('Not set')).toBeTruthy();
  });

  it('shows the current target with progress', async () => {
    targetResponse = {
      target: { scope: 'juz', juz: 30 },
      progress: { total: 564, memorized: 3, this_week: 0, pace_status: null },
    };
    await render(wrap(<Child />));
    await waitFor(() => expect(screen.getByText('Juz 30 · 3 / 564 ayat')).toBeTruthy());
    await press('Change target');
    expect(router.push).toHaveBeenCalledWith({ pathname: '/family/target', params: { id: 'l2' } });
  });

  it('confirms a stage move, then PATCHes the level', async () => {
    const alert = confirmAlert();
    await render(wrap(<Child />));
    await press('Reading fluently');
    expect(alert).toHaveBeenCalledWith('Move Yusuf to Reading fluently?', undefined, expect.any(Array));
    const buttons = alert.mock.calls[0][2] as AlertButton[];
    await act(async () => buttons.find((b) => b.text === 'Move')?.onPress?.());
    await waitFor(() => expect(writes('PATCH')).toHaveLength(1));
    expect(writes('PATCH')[0]).toEqual(['/v1/learners/l2', { method: 'PATCH', body: { level: 'reads_fluently' } }]);
    expect(haptics.select).toHaveBeenCalled();
  });

  it('makes no call when the stage move is cancelled or the stage is the current one', async () => {
    const alert = confirmAlert();
    await render(wrap(<Child />));
    await press('Learning letters');
    expect(alert).not.toHaveBeenCalled();
    await press('Memorizing');
    const buttons = alert.mock.calls[0][2] as AlertButton[];
    await act(async () => buttons.find((b) => b.text === 'Cancel')?.onPress?.());
    expect(writes()).toHaveLength(0);
  });

  it('PATCHes the goal and shows a server 400 inline', async () => {
    await render(wrap(<Child />));
    await fireEvent.press(screen.getByRole('radio', { name: 'Understand' }));
    await waitFor(() => expect(writes('PATCH')).toHaveLength(1));
    expect(writes('PATCH')[0][1].body).toEqual({ goal: 'understand' });

    mockApi.mockRejectedValueOnce(new ApiError(400, 'bad_request', 'Goal not allowed'));
    await fireEvent.press(screen.getByRole('radio', { name: 'Daily reading' }));
    await waitFor(() => expect(screen.getByText('Goal not allowed')).toBeTruthy());
    expect(haptics.warn).toHaveBeenCalled();
  });

  it('saves the wird with the Flutter body', async () => {
    await render(wrap(<Child />));
    await fireEvent.press(screen.getByRole('radio', { name: 'Pages' }));
    await press('Increase amount');
    await press('Save daily goal');
    await waitFor(() => expect(writes('PUT')).toHaveLength(1));
    expect(writes('PUT')[0]).toEqual([
      '/v1/learners/l2/wird',
      { method: 'PUT', body: { unit: 'pages', amount: 6, reminder_time: '06:00', timezone: 'Asia/Dubai' } },
    ]);
  });

  it('sends one wird PUT for two taps in one frame', async () => {
    await render(wrap(<Child />));
    const save = screen.getByRole('button', { name: 'Save daily goal' });
    await act(async () => {
      fireEvent.press(save);
      fireEvent.press(save);
    });
    await waitFor(() => expect(writes('PUT')).toHaveLength(1));
  });

  it('edits the nickname with PATCH', async () => {
    await render(wrap(<Child />));
    await press('Edit');
    await fireEvent.changeText(screen.getByLabelText('Nickname'), ' Yusuf K ');
    await press('Save nickname');
    await waitFor(() => expect(writes('PATCH')).toHaveLength(1));
    expect(writes('PATCH')[0][1].body).toEqual({ nickname: 'Yusuf K' });
    await waitFor(() => expect(screen.queryByLabelText('Nickname')).toBeNull());
  });

  it('keeps Remove disabled until the nickname matches, then deletes and goes back', async () => {
    await render(wrap(<Child />));
    const remove = screen.getByRole('button', { name: 'Remove Yusuf' });
    expect(remove.props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(screen.getByLabelText('Type the nickname to confirm'), 'yusuf');
    expect(screen.getByRole('button', { name: 'Remove Yusuf' }).props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(screen.getByLabelText('Type the nickname to confirm'), 'Yusuf');
    await press('Remove Yusuf');
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(writes('DELETE')[0][0]).toBe('/v1/learners/l2');
  });

  it('moves the active profile to the adult when the active child is removed', async () => {
    (useActiveLearnerId as jest.Mock).mockReturnValue('l2');
    const stop = jest.fn();
    usePlayer.setState({ chapter: 2, playing: true, stop });
    await render(wrap(<Child />));
    await fireEvent.changeText(screen.getByLabelText('Type the nickname to confirm'), 'Yusuf');
    await press('Remove Yusuf');
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(useLearner.getState().learnerId).toBe('l1');
    // Playback must not cross profiles.
    expect(stop).toHaveBeenCalled();
  });

  it('stays and shows the error when Remove fails', async () => {
    mockApi.mockImplementation(async (_p: string, opts?: { method?: string }) => {
      if (opts?.method === 'DELETE') throw new ApiError(500, 'server', 'Could not remove');
      return {};
    });
    await render(wrap(<Child />));
    await fireEvent.changeText(screen.getByLabelText('Type the nickname to confirm'), 'Yusuf');
    await press('Remove Yusuf');
    await waitFor(() => expect(screen.getByText('Could not remove')).toBeTruthy());
    expect(router.back).not.toHaveBeenCalled();
  });

  it('has no Remove for the adult own profile', async () => {
    mockParams = { id: 'l1' };
    await render(wrap(<Child />));
    expect(screen.getAllByText('Aisha').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /^Remove/ })).toBeNull();
    expect(screen.getByRole('radio', { name: 'Understand' })).toBeTruthy();
  });

  it('shows Profile not found with a Back button for an unknown id', async () => {
    mockParams = { id: 'zzz' };
    await render(wrap(<Child />));
    expect(screen.getAllByText('Profile not found').length).toBeGreaterThan(0);
    await press('Back');
    expect(router.back).toHaveBeenCalled();
  });

  it('fires no learner requests for a foreign or removed id', async () => {
    mockParams = { id: 'zzz' };
    await render(wrap(<Child />));
    await act(async () => {});
    expect(mockApi.mock.calls.filter(([path]) => String(path).includes('zzz'))).toEqual([]);
    expect((useWird as jest.Mock).mock.calls.every(([id]) => id === null)).toBe(true);
  });

  it('shows an error card with retry when /me fails', async () => {
    const refetch = jest.fn().mockResolvedValue(undefined);
    (useMe as jest.Mock).mockReturnValue({ ...query({ error: new Error('offline') }), refetch });
    await render(wrap(<Child />));
    expect(screen.getByText('offline')).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    expect(refetch).toHaveBeenCalled();
  });
});

describe('Target sheet', () => {
  const field = (label: string) => screen.getByLabelText(label);

  it('saves a juz 30 target', async () => {
    mockApi.mockImplementation(async (_p: string, opts?: { method?: string }) =>
      opts?.method === 'PUT'
        ? { target: { scope: 'juz', juz: 30 }, progress: { total: 564, memorized: 0, this_week: 0 } }
        : { target: null },
    );
    await render(wrap(<Target />));
    await waitFor(() => expect(screen.getByLabelText('Juz (1–30)')).toBeTruthy());
    await fireEvent.changeText(field('Juz (1–30)'), '30');
    await press('Save target');
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(writes('PUT')[0]).toEqual([
      '/v1/learners/l2/hifz/target',
      { method: 'PUT', body: { scope: 'juz', juz: 30 } },
    ]);
  });

  const pick = async (field: 'From surah' | 'To surah', surah: string) => {
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${field}`) }));
    await fireEvent.press(screen.getByRole('radio', { name: surah }));
  };
  const toSurahs = async () => {
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Surahs' })).toBeTruthy());
    await fireEvent.press(screen.getByRole('radio', { name: 'Surahs' }));
  };

  it('picks surahs by name and saves the range', async () => {
    mockApi.mockImplementation(async (_p: string, opts?: { method?: string }) =>
      opts?.method === 'PUT'
        ? {
            target: { scope: 'surahs', from_chapter: 67, to_chapter: 114 },
            progress: { total: 100, memorized: 0, this_week: 0 },
          }
        : { target: null },
    );
    await render(wrap(<Target />));
    await toSurahs();
    expect(screen.getByRole('button', { name: 'From surah: not chosen' })).toBeTruthy();
    // The list only opens on tap, and closes after a choice.
    expect(screen.queryByRole('radio', { name: '67 · Al-Mulk' })).toBeNull();
    await pick('From surah', '67 · Al-Mulk');
    expect(screen.queryByRole('radio', { name: '67 · Al-Mulk' })).toBeNull();
    expect(screen.getByRole('button', { name: 'From surah: 67 · Al-Mulk' })).toBeTruthy();
    expect(screen.getByText('67 · Al-Mulk')).toBeTruthy();
    await pick('To surah', '114 · An-Nas');
    await press('Save target');
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(writes('PUT')[0]).toEqual([
      '/v1/learners/l2/hifz/target',
      { method: 'PUT', body: { scope: 'surahs', from_chapter: 67, to_chapter: 114 } },
    ]);
  });

  it('starts the pickers from the current range', async () => {
    targetResponse = {
      target: { scope: 'surahs', from_chapter: 67, to_chapter: 114 },
      progress: { total: 100, memorized: 3, this_week: 0, pace_status: null },
    };
    await render(wrap(<Target />));
    await waitFor(() => expect(screen.getByRole('button', { name: 'From surah: 67 · Al-Mulk' })).toBeTruthy());
    expect(screen.getByRole('button', { name: 'To surah: 114 · An-Nas' })).toBeTruthy();
  });

  it('asks for both surahs when one is missing, without calling the server', async () => {
    await render(wrap(<Target />));
    await toSurahs();
    await pick('From surah', '67 · Al-Mulk');
    await press('Save target');
    expect(screen.getByText('Enter both surahs')).toBeTruthy();
    expect(writes()).toHaveLength(0);
  });

  it('rejects a last surah before the first without calling the server', async () => {
    await render(wrap(<Target />));
    await toSurahs();
    await pick('From surah', '114 · An-Nas');
    await pick('To surah', '67 · Al-Mulk');
    await press('Save target');
    expect(screen.getByText('The first surah must come before the last')).toBeTruthy();
    expect(writes()).toHaveLength(0);
    expect(router.back).not.toHaveBeenCalled();
  });

  it('shows a server 400 inline', async () => {
    mockApi.mockImplementation(async (_p: string, opts?: { method?: string }) => {
      if (opts?.method === 'PUT') throw new ApiError(400, 'bad_request', 'Invalid target');
      return { target: null };
    });
    await render(wrap(<Target />));
    await waitFor(() => expect(screen.getByLabelText('Juz (1–30)')).toBeTruthy());
    await fireEvent.changeText(field('Juz (1–30)'), '5');
    await press('Save target');
    await waitFor(() => expect(screen.getByText('Invalid target')).toBeTruthy());
    expect(router.back).not.toHaveBeenCalled();
  });

  it('clears an existing target with DELETE', async () => {
    targetResponse = {
      target: { scope: 'juz', juz: 30 },
      progress: { total: 564, memorized: 3, this_week: 0, pace_status: null },
    };
    await render(wrap(<Target />));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Clear target' })).toBeTruthy());
    await press('Clear target');
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(writes('DELETE')[0][0]).toBe('/v1/learners/l2/hifz/target');
  });
});
