import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Share } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Settings from '../../app/settings';
import { useActiveLearnerId, useMe } from '../../src/api/queries';
import { useReadingStats } from '../../src/api/reading';
import { copy } from '../../src/copy';
import { usePrayerSettings } from '../../src/features/prayer/settings';
import { useThemeSettings } from '../../src/theme/settings';
import { settingsText } from '../../src/features/settings/settingsText';
import Constants from 'expo-constants';

// Previews read Al-Fatihah from the reader's verses; these tests have no server, so the lines are empty.
jest.mock('../../src/features/reader/useSampleAyat', () => ({ useSampleAyat: () => ({ ayah: () => '', words: () => '' }) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), canGoBack: () => true, replace: jest.fn() } }));
jest.mock('../../src/haptics', () => ({ haptics: { select: jest.fn(), warn: jest.fn() } }));
jest.mock('../../src/api/queries', () => ({
  useActiveLearnerId: jest.fn(),
  useMe: jest.fn(),
  useReciters: () => ({ data: [{ id: 7, kind: 'ayah', source: 'qf', name: 'Mishari Rashid al-Afasy' }] }),
}));
jest.mock('../../src/api/reading', () => ({ useReadingStats: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const ui = (
  <SafeAreaProvider initialMetrics={{ frame, insets }}>
    <Settings />
  </SafeAreaProvider>
);

type Mod = { $type: string; params: unknown[] };
let share: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  useThemeSettings.setState({ family: 'paper', appearance: 'system', glass: 'balanced' });
  usePrayerSettings.setState({
    method: 'mwl',
    asrSchool: 'standard',
    cityId: 'london',
    useDeviceLocation: true,
    hijriAdjustment: 0,
    notificationsEnabled: false,
    enabledPrayers: { Fajr: true, Dhuhr: true, Asr: true, Maghrib: true, Isha: true },
    advanceMinutes: 0,
  });
  (useMe as jest.Mock).mockReturnValue({ data: { learners: [{ id: 'l1', displayName: 'Aisha' }] } });
  (useActiveLearnerId as jest.Mock).mockReturnValue('l1');
  (useReadingStats as jest.Mock).mockReturnValue({ data: { ayatRead: 748, points: 1230, seconds: 0, chapters: [] } });
  share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
});

describe('Settings in SwiftUI', () => {
  it('is a SwiftUI screen titled Settings with the Look card, the board groups and no share banner', async () => {
    await render(ui);
    expect(screen.getByTestId('settings-swift')).toBeTruthy();
    const mods = (screen.getByTestId('swift-scroll').props.modifiers ?? []) as Mod[];
    expect(mods).toEqual(expect.arrayContaining([expect.objectContaining({ $type: 'navigationTitle', params: ['Settings'] })]));
    expect(screen.queryByTestId('share-banner')).toBeNull();
    expect(screen.getByTestId('settings-look-card')).toBeTruthy();
    for (const t of [
      settingsText.groupAccount,
      copy.settingsReading,
      settingsText.groupReminders,
      settingsText.groupAbout,
      settingsText.accentAndPresets,
    ]) {
      expect(screen.getAllByText(t).length).toBeGreaterThanOrEqual(1);
    }
    // Prayer settings have their own screen now.
    expect(screen.queryByText(copy.prayerCalculationMethod)).toBeNull();
  });

  it('has a Listening group that names the reciter and opens the reciter list', async () => {
    await render(ui);
    expect(screen.getAllByText(copy.settingsListening).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Mishari Rashid al-Afasy')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${copy.reciter},`) }));
    expect(router.push).toHaveBeenLastCalledWith('/reader/reciter');
  });

  it('the filter narrows the screen to one part', async () => {
    await render(ui);
    expect(screen.getByTestId(`chips-${copy.settingsFilter}`)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.settingsListening }));
    expect(screen.queryByRole('button', { name: copy.settingsShare })).toBeNull();
    expect(screen.queryByTestId('settings-look-card')).toBeNull();
    expect(screen.getAllByText(copy.settingsListening).length).toBeGreaterThanOrEqual(2);
  });

  it('the Share row opens the share sheet, and a dismissed sheet is not an error', async () => {
    await render(ui);
    await fireEvent.press(screen.getByRole('button', { name: copy.settingsShare }));
    expect(share).toHaveBeenCalledTimes(1);
    expect(share).toHaveBeenCalledWith({ message: copy.shareMessage });
    share.mockRejectedValue(new Error('dismissed'));
    await fireEvent.press(screen.getByRole('button', { name: copy.settingsShare }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('real rows open their screens', async () => {
    await render(ui);
    const open = async (name: string, to: unknown, fn: 'push' | 'navigate' = 'push') => {
      await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${name}`) }));
      expect(router[fn]).toHaveBeenLastCalledWith(to);
    };
    await open(copy.settingsReader, '/reader/settings');
    await open(copy.settingsDailyGoal, { pathname: '/family/daily-goal', params: { id: 'l1' } });
    await open(copy.settingsLanguage, '/language?from=settings');
    await open(settingsText.offlineMushaf, '/offline-mushaf');
    await open(settingsText.ayahOfDay, '/daily-ayah');
    await open(copy.settingsPrayerTimes, '/prayer-settings');
    await open(copy.settingsWhatsNew, '/account/whats-new');
    await open(copy.settingsPrivacy, '/account/privacy');
    await open(copy.settingsAcknowledgements, '/account/about');
    await open(settingsText.yourAccount, '/account/profile');
    await open(`${copy.settingsFamily}, ${settingsText.familyHint}`, '/family', 'navigate');
    await open(settingsText.accentAndPresets, '/customize');
  });

  it('shows the app language and version, and omits unsupported rows', async () => {
    await render(ui);
    expect(screen.getByText('English')).toBeTruthy();
    expect(screen.getByText(`${settingsText.footerBy}\n${copy.settingsAppVersionValue(Constants.expoConfig?.version ?? '—')}`)).toBeTruthy();
    for (const label of [
      copy.settingsNotifications,
      copy.settingsDownloads,
      copy.settingsFeedback,
      copy.settingsContact,
      copy.settingsRate,
      copy.settingsTerms,
    ]) {
      expect(screen.queryByText(label)).toBeNull();
    }
  });

  it('no row hides its switch from VoiceOver', async () => {
    await render(ui);
    const switches = screen.getAllByRole('switch');
    expect(switches.length).toBeGreaterThan(1);
    for (const one of switches) {
      for (let up = one.parent; up; up = up.parent) {
        const mods = Array.isArray(up.props.modifiers) ? (up.props.modifiers as Mod[]) : [];
        expect(mods.map((m) => m.$type)).not.toContain('accessibilityElement');
      }
    }
  });

  it('the prayer reminders switch is a compact row that updates the prayer store', async () => {
    await render(ui);
    await fireEvent(screen.getByRole('switch', { name: copy.prayerReminder }), 'valueChange', true);
    await waitFor(() => expect(usePrayerSettings.getState().notificationsEnabled).toBe(true));
  });

  it('Daily reading goal is not a button without an active learner', async () => {
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await render(ui);
    expect(screen.queryByRole('button', { name: new RegExp(`^${copy.settingsDailyGoal}`) })).toBeNull();
  });
});
