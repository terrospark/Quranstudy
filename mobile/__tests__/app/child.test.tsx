import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert, StyleSheet, type AlertButton } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import DailyGoal from '../../app/family/daily-goal';
import Goal from '../../app/family/goal';
import Child from '../../app/family/[id]';
import Name from '../../app/family/name';
import Remove from '../../app/family/remove';
import Target from '../../app/family/target';
import { ApiError } from '../../src/api/client';
import { localDate, useActiveLearnerId, useChapters, useMe, useDailyPortion } from '../../src/api/queries';
import type { Me } from '../../src/api/types';
import { usePlayer } from '../../src/audio/player';
import { config } from '../../src/config';
import { haptics } from '../../src/haptics';
import { useLearner } from '../../src/state/learner';
import { useReaderPosition } from '../../src/state/readerPosition';
import { copy } from '../../src/copy';
import { useInterfaceLanguage } from '../../src/i18n/store';
import { palette } from '../../src/theme/palettes';
import { useThemeSettings } from '../../src/theme/settings';
import { waitFor } from '../../src/test-utils/waitFor';
import { memPlanText as plan } from '../../src/features/memorize/memPlanText';
import { JUZ_SIZES } from '../../src/features/progress/quranIndex';

const mockApi = jest.fn();
let mockParams: { id?: string; field?: string } = { id: 'l2' };
jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
    dismiss: jest.fn(),
    dismissTo: jest.fn(),
  },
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
  useDailyPortion: jest.fn(),
}));
jest.mock('../../src/api/supabase', () => ({}));
jest.mock('../../src/haptics', () => ({
  haptics: { select: jest.fn(), tick: jest.fn(), complete: jest.fn(), success: jest.fn(), warn: jest.fn() },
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
const JUZ_30 = {
  target: { scope: 'juz', juz: 30 },
  progress: { total: 564, memorized: 141, this_week: 0, pace_status: null },
};
let targetResponse: unknown;

const dailyPortionWith = (settings: typeof SETTINGS | null) =>
  query({
    data: { settings, streak: { current: 3, longest: 8, graceAvailable: false, graceUsedOn: null } },
  });

beforeEach(() => {
  config.quranLockEnabled = false;
  jest.clearAllMocks();
  // These tests pin Noor colours; Sand is the default since the redesign.
  useThemeSettings.setState({ family: 'noor' });
  mockParams = { id: 'l2' };
  targetResponse = { target: null };
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  (useMe as jest.Mock).mockReturnValue(query({ data: me }));
  (useActiveLearnerId as jest.Mock).mockReturnValue('l1');
  (useChapters as jest.Mock).mockReturnValue(
    query({ data: [{ id: 67, nameSimple: 'Al-Mulk' }, { id: 114, nameSimple: 'An-Nas' }] }),
  );
  (useDailyPortion as jest.Mock).mockReturnValue(dailyPortionWith(SETTINGS));
  mockApi.mockImplementation(async (path: string, opts?: { method?: string }) => {
    if (path.includes('/daily-portion/history')) return { days: [{ date: localDate(), completed: true }] };
    if (path.endsWith('/hifz/summary')) return { chapters: [{ chapter: 78, memorized: 86, learning: 2 }] };
    if (path.endsWith('/hifz/target') && !opts?.method) return targetResponse;
    return {};
  });
  useLearner.setState({ learnerId: null });
  useReaderPosition.setState({ lastReaderPath: null });
});

const writes = (method?: string) =>
  mockApi.mock.calls.filter((c) => c[1]?.method && (!method || c[1].method === method));
const confirmAlert = () => jest.spyOn(Alert, 'alert').mockImplementation(() => {});
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const noSaveButton = () => expect(screen.queryByRole('button', { name: /save/i })).toBeNull();

describe('Child page', () => {
  it('header, three stat tiles, target tile hidden without a target', async () => {
    targetResponse = JUZ_30;
    await render(wrap(<Child />));
    expect(screen.getAllByText('Yusuf').length).toBeGreaterThan(0);
    expect(screen.getByText('Under 13 · Learning letters')).toBeTruthy();
    expect(screen.getAllByText('Y', { includeHiddenElements: true }).length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.getAllByTestId('stat-tile')).toHaveLength(3));
    expect(screen.getByLabelText('3 days flowing')).toBeTruthy();
    await waitFor(() => expect(screen.getByLabelText('86 ayat by heart')).toBeTruthy());
    expect(screen.getByLabelText('25% of Juz 30')).toBeTruthy();
    // The setting cards open their sheets.
    await press(/^Main goal/);
    expect(router.push).toHaveBeenCalledWith({ pathname: '/family/goal', params: { id: 'l2' } });
    await press(/^Daily Portion/);
    expect(router.push).toHaveBeenCalledWith({ pathname: '/family/daily-goal', params: { id: 'l2' } });
    await press(/^Memorization target/);
    expect(router.push).toHaveBeenCalledWith({ pathname: '/family/target', params: { id: 'l2' } });
    expect(screen.getByText('1 a week')).toBeTruthy();
    expect(screen.getByText('Changes save as you make them.')).toBeTruthy();
    noSaveButton();
  });

  it('says the sign-in card opens a page, not a sheet', async () => {
    await render(wrap(<Child />));
    const card = screen.getByRole('button', { name: /^Sign in on Yusuf/ });
    expect(card.props.accessibilityHint).toBe(copy.settingOpensPage);
    expect(screen.getByRole('button', { name: /^Main goal/ }).props.accessibilityHint).toBe('Opens a sheet to change it');
  });

  it('words the Daily Portion card by the Learner’s way, not by the reading goal alone', async () => {
    (useDailyPortion as jest.Mock).mockReturnValue(
      dailyPortionWith({ ...SETTINGS, ways: 'memorize', memorizeUnit: 'ayahs', memorizeAmount: 3 } as never),
    );
    await render(wrap(<Child />));
    expect(screen.getByText(copy.portionSummaryMemorize('3 ayat'))).toBeTruthy();
    expect(screen.queryByText('5 ayat a day')).toBeNull();
    await screen.unmount();
    (useDailyPortion as jest.Mock).mockReturnValue(
      dailyPortionWith({ ...SETTINGS, unit: 'pages', amount: 2, ways: 'either', memorizeUnit: 'ayahs', memorizeAmount: 3 } as never),
    );
    await render(wrap(<Child />));
    expect(screen.getByText(copy.portionSummaryEither('2 pages', '3 ayat'))).toBeTruthy();
  });

  it('hides the target tile without a target', async () => {
    await render(wrap(<Child />));
    await waitFor(() => expect(screen.getByLabelText('86 ayat by heart')).toBeTruthy());
    expect(screen.getAllByTestId('stat-tile')).toHaveLength(2);
    expect(screen.queryByText(/% of/)).toBeNull();
  });

  it.each([
    ['daily goal', '/daily-portion', 'Daily Portion'],
    ['target', '/hifz/target', 'Memorization target'],
    ['memorized summary', '/hifz/summary', null],
  ] as const)('shows an ErrorCard with retry when the %s fails', async (_what, failing, card) => {
    const refetch = jest.fn().mockResolvedValue(undefined);
    if (failing === '/daily-portion') {
      (useDailyPortion as jest.Mock).mockReturnValue({ ...query({ error: new Error('Network down') }), refetch });
    } else {
      mockApi.mockImplementation(async (path: string) => {
        if (path.endsWith(failing)) throw new ApiError(500, 'server', 'Network down');
        if (path.includes('/daily-portion/history')) return { days: [] };
        if (path.endsWith('/hifz/summary')) return { chapters: [{ chapter: 78, memorized: 86, learning: 2 }] };
        return { target: null };
      });
    }
    await render(wrap(<Child />));
    await waitFor(() => expect(screen.getByText('Network down')).toBeTruthy());
    expect(screen.queryAllByTestId('stat-tile')).toHaveLength(0);
    if (card) expect(screen.getByRole('button', { name: `${card}: Couldn't load` })).toBeTruthy();
    const apiCalls = mockApi.mock.calls.length;
    await press('Try again');
    if (failing === '/daily-portion') expect(refetch).toHaveBeenCalled();
    else await waitFor(() => expect(mockApi.mock.calls.slice(apiCalls).some(([p]) => String(p).endsWith(failing))).toBe(true));
  });

  it('opens the name sheet from the edit button', async () => {
    await render(wrap(<Child />));
    await press('Edit name');
    expect(router.push).toHaveBeenCalledWith({ pathname: '/family/name', params: { id: 'l2' } });
  });

  it('tapping a later stone confirms "Move Yusuf to Reading fluently?" then PATCHes level; Cancel sends nothing', async () => {
    const alert = confirmAlert();
    await render(wrap(<Child />));
    // The current stone asks nothing.
    await press('Learning letters');
    expect(alert).not.toHaveBeenCalled();

    await press('Memorizing');
    await act(async () => (alert.mock.calls[0][2] as AlertButton[]).find((b) => b.text === 'Cancel')?.onPress?.());
    expect(writes()).toHaveLength(0);

    await press('Reading fluently');
    expect(alert).toHaveBeenLastCalledWith('Move Yusuf to Reading fluently?', undefined, expect.any(Array));
    const buttons = alert.mock.calls[1][2] as AlertButton[];
    await act(async () => buttons.find((b) => b.text === 'Move')?.onPress?.());
    await waitFor(() => expect(writes('PATCH')).toHaveLength(1));
    expect(writes('PATCH')[0]).toEqual(['/v1/learners/l2', { method: 'PATCH', body: { level: 'reads_fluently' } }]);
    expect(haptics.select).toHaveBeenCalled();
  });

  it('lets stone labels wrap instead of truncating', async () => {
    await render(wrap(<Child />));
    for (const label of ['Starting out', 'Reading slowly', 'Reading fluently', 'Memorizing']) {
      const text = screen.getByText(label);
      expect(text.props.numberOfLines).toBe(2);
    }
  });

  it('history shows 14 drops oldest first with rest days distinct', async () => {
    await render(wrap(<Child />));
    await waitFor(() => expect(screen.getAllByTestId(/^drop-/)).toHaveLength(14));
    const ids = screen.getAllByTestId(/^drop-/).map((d) => d.props.testID);
    // Only today (the last drop) is done in the fixture.
    expect(ids[13]).toBe('drop-full');
    expect(ids.slice(0, 13).every((id) => id === 'drop-missed')).toBe(true);
    expect(screen.getByText('3 days flowing · Longest: 8')).toBeTruthy();
  });

  it('Remove is a quiet text button that opens the remove sheet', async () => {
    await render(wrap(<Child />));
    const remove = screen.getByRole('button', { name: 'Remove Yusuf' });
    const style = StyleSheet.flatten(remove.props.style);
    expect(style.backgroundColor).toBeUndefined();
    expect(style.borderWidth ?? 0).toBe(0);
    expect(style.minHeight).toBeGreaterThanOrEqual(44);
    await press('Remove Yusuf');
    expect(router.push).toHaveBeenCalledWith({ pathname: '/family/remove', params: { id: 'l2' } });
  });

  it('a child profile has no Quran Lock row while the feature flag is off', async () => {
    await render(wrap(<Child />));
    expect(screen.queryByRole('button', { name: /^Quran Lock/ })).toBeNull();
  });

  it('a child profile has no Quran Lock row, which is left out of the MVP even where the server enables it', async () => {
    config.quranLockEnabled = true;
    await render(wrap(<Child />));
    expect(screen.getByRole('button', { name: /^Main goal/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Quran Lock/ })).toBeNull();
  });

  it('the adult own profile has no Quran Lock row', async () => {
    mockParams = { id: 'l1' };
    await render(wrap(<Child />));
    expect(screen.getByRole('button', { name: /^Main goal/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Quran Lock/ })).toBeNull();
  });

  it('own profile has no Remove', async () => {
    mockParams = { id: 'l1' };
    await render(wrap(<Child />));
    expect(screen.getAllByText('Aisha').length).toBeGreaterThan(0);
    expect(screen.getByText('Adult · Reading fluently')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Remove/ })).toBeNull();
    expect(screen.getByRole('button', { name: /^Main goal/ })).toBeTruthy();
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
    expect((useDailyPortion as jest.Mock).mock.calls.every(([id]) => id === null)).toBe(true);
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

describe('Goal sheet', () => {
  it('the main-goal control is a SwiftUI segmented control on iOS', async () => {
    await render(wrap(<Goal />));
    expect(screen.getAllByTestId('swiftui-host').length).toBeGreaterThanOrEqual(1);
  });

  it('goal sheet saves on change with no Save button and rolls back on error with the message inline', async () => {
    await render(wrap(<Goal />));
    noSaveButton();
    await fireEvent.press(screen.getByRole('radio', { name: 'Understand' }));
    await waitFor(() => expect(writes('PATCH')).toHaveLength(1));
    expect(writes('PATCH')[0]).toEqual(['/v1/learners/l2', { method: 'PATCH', body: { goal: 'understand' } }]);
    expect(haptics.select).toHaveBeenCalled();

    mockApi.mockRejectedValueOnce(new ApiError(400, 'bad_request', 'Goal not allowed'));
    await fireEvent.press(screen.getByRole('radio', { name: 'Daily reading' }));
    await waitFor(() => expect(screen.getByText('Goal not allowed')).toBeTruthy());
    expect(haptics.warn).toHaveBeenCalled();
    // Rolled back to the last saved goal.
    expect(screen.getByRole('radio', { name: 'Understand' }).props.accessibilityState.selected).toBe(true);
    expect(screen.getByRole('radio', { name: 'Daily reading' }).props.accessibilityState.selected).toBe(false);
  });

  it('sends one PATCH for two taps in one frame', async () => {
    await render(wrap(<Goal />));
    const radio = screen.getByRole('radio', { name: 'Understand' });
    await act(async () => {
      fireEvent.press(radio);
      fireEvent.press(radio);
    });
    await act(async () => {});
    await waitFor(() => expect(writes('PATCH')).toHaveLength(1));
    await act(async () => {});
    expect(writes('PATCH')).toHaveLength(1);
  });
});

describe('Daily goal sheet', () => {
  const save = () => press('Save Daily Portion');

  it('PUTs the same body as before, once, when Save is pressed', async () => {
    await render(wrap(<DailyGoal />));
    await fireEvent.press(screen.getByRole('radio', { name: 'Pages' }));
    // Repeated stepper taps are one change on screen; nothing is sent until Save.
    await press('Increase amount');
    await press('Increase amount');
    expect(screen.getByLabelText('3 pages a day')).toBeTruthy();
    expect(writes('PUT')).toHaveLength(0);
    await save();
    await waitFor(() => expect(writes('PUT')).toHaveLength(1));
    expect(writes('PUT')[0]).toEqual([
      '/v1/learners/l2/daily-portion',
      { method: 'PUT', body: { unit: 'pages', amount: 3, reminder_time: '06:00', timezone: 'Asia/Dubai' } },
    ]);
  });

  it('sends the way, and the memorize side, when the Learner chooses Either', async () => {
    await render(wrap(<DailyGoal />));
    await fireEvent.press(screen.getByRole('radio', { name: 'Either' }));
    await save();
    await waitFor(() => expect(writes('PUT')).toHaveLength(1));
    expect(writes('PUT')[0][1].body).toEqual({
      unit: 'ayahs', amount: 5, reminder_time: '06:00', timezone: 'Asia/Dubai',
      ways: 'either', memorize_unit: 'ayahs', memorize_amount: 3,
    });
  });

  it('uses the device timezone when there are no settings yet', async () => {
    (useDailyPortion as jest.Mock).mockReturnValue(dailyPortionWith(null));
    const spy = jest
      .spyOn(Intl, 'DateTimeFormat')
      .mockImplementation(() => ({ resolvedOptions: () => ({ timeZone: 'Asia/Karachi' }) }) as Intl.DateTimeFormat);
    await render(wrap(<DailyGoal />));
    await fireEvent.press(screen.getByRole('radio', { name: 'Minutes' }));
    await press('Set a Daily Portion');
    await waitFor(() => expect(writes('PUT')).toHaveLength(1));
    expect(writes('PUT')[0][1].body).toEqual({ unit: 'minutes', amount: 10, reminder_time: null, timezone: 'Asia/Karachi' });
    spy.mockRestore();
  });

  it('starts the portion from where the Learner is reading', async () => {
    useReaderPosition.setState({ lastReaderPath: '/reader/67?verse=12' });
    await render(wrap(<DailyGoal />));
    expect(screen.getByText('Start from')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: "Where I'm reading" }));
    await save();
    await waitFor(() => expect(writes('PUT')).toHaveLength(1));
    expect(writes('PUT')[0][1].body).toEqual({
      unit: 'ayahs', amount: 5, reminder_time: '06:00', timezone: 'Asia/Dubai', start_position: '67:12',
    });
  });

  it('starts the portion from a chosen surah', async () => {
    await render(wrap(<DailyGoal />));
    expect(screen.queryByRole('radio', { name: /An-Nas/ })).toBeNull();
    // The Choose a surah pill brings up the list.
    await fireEvent.press(screen.getByRole('radio', { name: 'Choose a surah' }));
    await fireEvent.press(screen.getByRole('radio', { name: /An-Nas/ }));
    expect(screen.queryByRole('radio', { name: /An-Nas/ })).toBeNull();
    await save();
    await waitFor(() => expect(writes('PUT')).toHaveLength(1));
    expect(writes('PUT')[0][1].body.start_position).toBe('114:1');
  });

  it('offers no start for a portion counted in minutes', async () => {
    (useDailyPortion as jest.Mock).mockReturnValue(dailyPortionWith({ ...SETTINGS, unit: 'minutes' }));
    await render(wrap(<DailyGoal />));
    expect(screen.queryByText('Start from')).toBeNull();
  });

  it('shows the server message when the PUT fails, and keeps the choice', async () => {
    mockApi.mockImplementation(async (_p: string, opts?: { method?: string }) => {
      if (opts?.method === 'PUT') throw new ApiError(400, 'bad_request', 'Amount too large');
      return {};
    });
    await render(wrap(<DailyGoal />));
    await fireEvent.press(screen.getByRole('radio', { name: 'Pages' }));
    await save();
    await waitFor(() => expect(screen.getByText('Amount too large')).toBeTruthy());
    expect(screen.getByRole('radio', { name: 'Pages' }).props.accessibilityState.selected).toBe(true);
    expect(haptics.warn).toHaveBeenCalled();
  });
});

describe('Name sheet', () => {
  it('saves the trimmed nickname when editing ends, with no Save button', async () => {
    await render(wrap(<Name />));
    noSaveButton();
    const input = screen.getByLabelText('Nickname');
    await fireEvent.changeText(input, ' Yusuf K ');
    await fireEvent(input, 'endEditing');
    await waitFor(() => expect(writes('PATCH')).toHaveLength(1));
    expect(writes('PATCH')[0][1].body).toEqual({ nickname: 'Yusuf K' });
  });

  it('saves a typed nickname when the sheet closes before editing ends', async () => {
    const view = await render(wrap(<Name />));
    await fireEvent.changeText(screen.getByLabelText('Nickname'), ' Yusuf K ');
    expect(writes()).toHaveLength(0);
    await view.unmount();
    await waitFor(() => expect(writes('PATCH')).toHaveLength(1));
    expect(writes('PATCH')[0][1].body).toEqual({ nickname: 'Yusuf K' });
  });

  it('does not save an invalid nickname when the sheet closes', async () => {
    const view = await render(wrap(<Name />));
    await fireEvent.changeText(screen.getByLabelText('Nickname'), '  ');
    await view.unmount();
    await act(async () => {});
    expect(writes()).toHaveLength(0);
  });

  it('rejects an empty nickname without calling the server', async () => {
    await render(wrap(<Name />));
    const input = screen.getByLabelText('Nickname');
    await fireEvent.changeText(input, '   ');
    await fireEvent(input, 'endEditing');
    expect(screen.getByText('Enter a nickname, 1 to 30 characters.')).toBeTruthy();
    expect(writes()).toHaveLength(0);
  });
});

describe('Remove sheet', () => {
  it('the sheet requires the typed name (trimmed, any capitals)', async () => {
    await render(wrap(<Remove />));
    noSaveButton();
    const button = () => screen.getByRole('button', { name: 'Remove Yusuf' });
    const input = screen.getByLabelText('Type the nickname to confirm');
    expect(button().props.accessibilityState.disabled).toBe(true);
    // Disabled destructive buttons are outlined, never faded.
    const style = StyleSheet.flatten(button().props.style);
    expect(style.opacity ?? 1).toBe(1);
    expect(style.borderColor).toBe(palette('noor', false).outline);
    await fireEvent.changeText(input, 'Yusuf2');
    expect(button().props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(input, 'Yusuf ');
    expect(button().props.accessibilityState.disabled).toBe(false);
    await press('Remove Yusuf');
    await waitFor(() => expect(router.dismiss).toHaveBeenCalledWith(2));
    expect(writes('DELETE')[0][0]).toBe('/v1/learners/l2');
  });

  it('moves the active profile to the adult when the active child is removed', async () => {
    (useActiveLearnerId as jest.Mock).mockReturnValue('l2');
    const stop = jest.fn();
    usePlayer.setState({ chapter: 2, playing: true, stop });
    await render(wrap(<Remove />));
    await fireEvent.changeText(screen.getByLabelText('Type the nickname to confirm'), 'Yusuf');
    await press('Remove Yusuf');
    await waitFor(() => expect(router.dismiss).toHaveBeenCalledWith(2));
    expect(useLearner.getState().learnerId).toBe('l1');
    // Playback must not cross profiles.
    expect(stop).toHaveBeenCalled();
  });

  it('stays and shows the error when Remove fails', async () => {
    mockApi.mockImplementation(async (_p: string, opts?: { method?: string }) => {
      if (opts?.method === 'DELETE') throw new ApiError(500, 'server', 'Could not remove');
      return {};
    });
    await render(wrap(<Remove />));
    await fireEvent.changeText(screen.getByLabelText('Type the nickname to confirm'), 'Yusuf');
    await press('Remove Yusuf');
    await waitFor(() => expect(screen.getByText('Could not remove')).toBeTruthy());
    expect(router.dismiss).not.toHaveBeenCalled();
    expect(router.dismissTo).not.toHaveBeenCalled();
  });

  it('has nothing to remove on the adult own profile', async () => {
    mockParams = { id: 'l1' };
    await render(wrap(<Remove />));
    expect(screen.queryByRole('button', { name: /^Remove/ })).toBeNull();
  });
});

describe('Target sheet', () => {
  const target = (body: object) => ['/v1/learners/l2/hifz/target', { method: 'PUT', body }];

  it('saves a juz as soon as the stepper moves, with no Save button', async () => {
    mockApi.mockImplementation(async (_p: string, opts?: { method?: string }) =>
      opts?.method === 'PUT' ? JUZ_30 : { target: null },
    );
    await render(wrap(<Target />));
    await waitFor(() => expect(screen.getByRole('button', { name: plan.nextJuz })).toBeTruthy());
    noSaveButton();
    await press(plan.nextJuz);
    await waitFor(() => expect(writes('PUT')).toHaveLength(1));
    expect(writes('PUT')[0]).toEqual(target({ scope: 'juz', juz: 1 }));
    expect(haptics.select).toHaveBeenCalled();
  });

  it('steps the juz from the current target, and keeps it within 1 to 30', async () => {
    targetResponse = JUZ_30;
    await render(wrap(<Target />));
    await waitFor(() => expect(screen.getByLabelText(copy.targetSurahChoice(copy.targetJuzField, `${copy.targetJuz(30)} · ${plan.ayatCount(JUZ_SIZES[29]!)}`))).toBeTruthy());
    expect(screen.getByRole('button', { name: plan.nextJuz }).props.accessibilityState?.disabled).toBe(true);
    await press(plan.previousJuz);
    await waitFor(() => expect(writes('PUT')).toHaveLength(1));
    expect(writes('PUT')[0]).toEqual(target({ scope: 'juz', juz: 29 }));
  });

  it('saves a typed pace when the sheet closes before editing ends', async () => {
    targetResponse = JUZ_30;
    const view = await render(wrap(<Target />));
    await waitFor(() => expect(screen.getByLabelText(copy.targetPace)).toBeTruthy());
    await fireEvent.changeText(screen.getByLabelText(copy.targetPace), '7');
    expect(writes()).toHaveLength(0);
    await view.unmount();
    await waitFor(() => expect(writes('PUT')).toHaveLength(1));
    expect(writes('PUT')[0]).toEqual(target({ scope: 'juz', juz: 30, weekly_pace: 7 }));
  });

  it('surah steppers set from and to, saving only once both are chosen', async () => {
    await render(wrap(<Target />));
    await waitFor(() => expect(screen.getByRole('radio', { name: copy.targetKindSurahs })).toBeTruthy());
    await fireEvent.press(screen.getByRole('radio', { name: copy.targetKindSurahs }));
    await press(plan.laterFirstSurah);
    await act(async () => {});
    expect(writes()).toHaveLength(0);
    expect(screen.queryByText(copy.targetErrBoth)).toBeNull();
    await press(plan.laterLastSurah);
    await waitFor(() => expect(writes('PUT')).toHaveLength(1));
    expect(writes('PUT')[0]).toEqual(target({ scope: 'surahs', from_chapter: 1, to_chapter: 1 }));
  });

  it('an inverted range shows the error and saves nothing until it is fixed', async () => {
    targetResponse = {
      target: { scope: 'surahs', from_chapter: 67, to_chapter: 67 },
      progress: { total: 30, memorized: 3, this_week: 0, pace_status: null },
    };
    await render(wrap(<Target />));
    await waitFor(() => expect(screen.getByRole('button', { name: plan.earlierLastSurah })).toBeTruthy());
    await press(plan.earlierLastSurah);
    await waitFor(() => expect(screen.getByText(copy.targetErrOrder)).toBeTruthy());
    expect(writes()).toHaveLength(0);
    // Moving the first surah back too makes the range valid (66 to 66), so it saves at once.
    await press(plan.earlierFirstSurah);
    await waitFor(() => expect(writes('PUT')).toHaveLength(1));
    expect(writes('PUT')[0]).toEqual(target({ scope: 'surahs', from_chapter: 66, to_chapter: 66 }));
    expect(screen.queryByText(copy.targetErrOrder)).toBeNull();
  });

  it('starts the steppers from the current range', async () => {
    targetResponse = {
      target: { scope: 'surahs', from_chapter: 67, to_chapter: 114 },
      progress: { total: 100, memorized: 3, this_week: 0, pace_status: null },
    };
    await render(wrap(<Target />));
    await waitFor(() => expect(screen.getByLabelText(copy.targetSurahChoice(copy.targetFromSurah, '67 · Al-Mulk'))).toBeTruthy());
    expect(screen.getByLabelText(copy.targetSurahChoice(copy.targetToSurah, '114 · An-Nas'))).toBeTruthy();
    expect(screen.getByRole('button', { name: plan.laterLastSurah }).props.accessibilityState?.disabled).toBe(true);
  });

  it('shows a server 400 inline', async () => {
    mockApi.mockImplementation(async (_p: string, opts?: { method?: string }) => {
      if (opts?.method === 'PUT') throw new ApiError(400, 'bad_request', 'Invalid target');
      return { target: null };
    });
    await render(wrap(<Target />));
    await waitFor(() => expect(screen.getByRole('button', { name: plan.nextJuz })).toBeTruthy());
    await press(plan.nextJuz);
    await waitFor(() => expect(screen.getByText('Invalid target')).toBeTruthy());
    expect(haptics.warn).toHaveBeenCalled();
  });

  it('names the sheet, its two kinds and its fields', async () => {
    await render(wrap(<Target />));
    await waitFor(() => expect(screen.getByRole('header', { name: copy.targetSheetTitle })).toBeTruthy());
    expect(screen.getByRole('radio', { name: copy.targetKindJuz })).toBeTruthy();
    expect(screen.getByText(copy.targetJuzField)).toBeTruthy();
    expect(screen.getByText(copy.targetPaceHint)).toBeTruthy();
    expect(screen.queryByRole('button', { name: copy.clearTarget })).toBeNull();
    await fireEvent.press(screen.getByRole('radio', { name: copy.targetKindSurahs }));
    expect(screen.getByText(copy.targetFromSurah)).toBeTruthy();
    expect(screen.getByText(copy.targetToSurah)).toBeTruthy();
    expect(screen.getAllByText(copy.targetNotChosen)).toHaveLength(2);
  });

  it('has no English left in Hausa, including the reason a target cannot be saved', async () => {
    useInterfaceLanguage.setState({ account: 'ha' });
    try {
      targetResponse = {
        target: { scope: 'surahs', from_chapter: 67, to_chapter: 67 },
        progress: { total: 30, memorized: 3, this_week: 0, pace_status: null },
      };
      await render(wrap(<Target />));
      await waitFor(() => expect(screen.getByRole('button', { name: plan.earlierLastSurah })).toBeTruthy());
      await press(plan.earlierLastSurah);
      await waitFor(() => expect(screen.getByText(copy.targetErrOrder)).toBeTruthy());
      expect(screen.queryByText(/Memorization target|New ayat|Leave empty|Clear target|Choose a juz|Loading/)).toBeNull();
      expect(writes('PUT')).toHaveLength(0);
    } finally {
      useInterfaceLanguage.setState({ account: null });
    }
  });

  it('clears an existing target with DELETE', async () => {
    targetResponse = JUZ_30;
    await render(wrap(<Target />));
    await waitFor(() => expect(screen.getByRole('button', { name: copy.clearTarget })).toBeTruthy());
    await press(copy.clearTarget);
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(writes('DELETE')[0][0]).toBe('/v1/learners/l2/hifz/target');
  });
});
