import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Share } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Settings from '../../app/settings';
import { useActiveLearnerId, useMe } from '../../src/api/queries';
import { useReadingStats } from '../../src/api/reading';
import { copy } from '../../src/copy';
import { usePrayerSettings } from '../../src/features/prayer/settings';
import { useThemeSettings } from '../../src/theme/settings';
import Constants from 'expo-constants';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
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
  useThemeSettings.setState({ family: 'paper', appearance: 'system', reduceGlass: false });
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
  it('is a SwiftUI screen titled Settings with the six groups and no share banner', async () => {
    await render(ui);
    expect(screen.getByTestId('settings-swift')).toBeTruthy();
    const mods = (screen.getByTestId('swift-scroll').props.modifiers ?? []) as Mod[];
    expect(mods).toEqual(expect.arrayContaining([expect.objectContaining({ $type: 'navigationTitle', params: ['Settings'] })]));
    expect(screen.queryByTestId('share-banner')).toBeNull();
    for (const t of [
      copy.settingsPrayerTimes,
      copy.settingsPrayerNotifications,
      copy.settingsReading,
      copy.settingsAppearance,
      copy.settingsCommunity,
      copy.settingsAboutGroup,
      copy.settingsProfileGroup,
    ]) {
      expect(screen.getAllByText(t).length).toBeGreaterThanOrEqual(1);
    }
  });

  it('has a Listening group that names the reciter and opens the reciter list', async () => {
    await render(ui);
    expect(screen.getAllByText(copy.settingsListening).length).toBeGreaterThanOrEqual(2);
    await fireEvent.press(screen.getByRole('button', { name: `${copy.reciter}, Mishari Rashid al-Afasy` }));
    expect(router.push).toHaveBeenLastCalledWith('/reader/reciter');
  });

  it('the filter narrows the screen to one part', async () => {
    await render(ui);
    const chips = screen.getByTestId(`chips-${copy.settingsFilter}`);
    expect(chips).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.settingsListening }));
    expect(screen.queryByRole('button', { name: copy.settingsShare })).toBeNull();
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
    await open(copy.settingsWhatsNew, '/account/whats-new');
    await open(copy.settingsPrivacy, '/account/privacy');
    await open(copy.settingsAcknowledgements, '/account/about');
    await open(copy.settingsProfile, '/account/profile');
    await open(copy.settingsFamily, '/family', 'navigate');
  });

  it('shows the app language and version, and omits unsupported rows', async () => {
    await render(ui);
    expect(screen.getByText('English')).toBeTruthy();
    expect(screen.getByText(copy.settingsAppVersionValue(Constants.expoConfig?.version ?? '—'))).toBeTruthy();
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

  it('native prayer controls update the shared prayer settings store', async () => {
    await render(ui);
    expect(screen.getAllByText(copy.prayerCalculationMethod)).toHaveLength(1);
    await fireEvent.press(screen.getByRole('radio', { name: copy.prayerMethodIsna }));
    expect(usePrayerSettings.getState().method).toBe('isna');
    await fireEvent.press(screen.getByRole('radio', { name: copy.prayerAsrHanafi }));
    expect(usePrayerSettings.getState().asrSchool).toBe('hanafi');
    await fireEvent.press(screen.getByRole('radio', { name: copy.prayerHijriMinusOne }));
    expect(usePrayerSettings.getState().hijriAdjustment).toBe(-1);
    await fireEvent(screen.getByRole('switch', { name: copy.prayerReminder }), 'valueChange', true);
    expect(usePrayerSettings.getState().notificationsEnabled).toBe(true);
    expect(screen.getByRole('switch', { name: copy.prayerReminderAccessibilityLabel(copy.prayerFajr) })).toBeTruthy();
  });

  it('Reading counter and Qur’an completion show the live numbers and open Read', async () => {
    await render(ui);
    await fireEvent.press(screen.getByRole('button', { name: `${copy.settingsCounter}, 748${copy.ayatSuffix}` }));
    expect(router.navigate).toHaveBeenLastCalledWith('/read');
    expect(screen.getByRole('button', { name: `${copy.settingsCompletion}, 12% · ${copy.ofAyat(748, 6236)}` })).toBeTruthy();
  });

  it('Daily reading goal is not a button without an active learner', async () => {
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await render(ui);
    expect(screen.queryByRole('button', { name: copy.settingsDailyGoal })).toBeNull();
  });

  it('the Customise row opens the Customise screen', async () => {
    await render(ui);
    await fireEvent.press(screen.getByRole('button', { name: `${copy.customizeTitle}, ${copy.customizeHint}` }));
    expect(router.push).toHaveBeenCalledWith('/customize');
  });
});
