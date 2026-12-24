import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { Appearance, Share, StyleSheet, Text } from 'react-native';
import { waitFor } from '../../src/test-utils/waitFor';
import { api } from '../../src/api/client';
import { queryClient } from '../../src/api/queryClient';
import { supabase } from '../../src/api/supabase';
import { useReaderSettings } from '../../src/features/reader/readerSettings';
import { copy } from '../../src/copy';
import Constants from 'expo-constants';
import { contrast } from '../../src/theme/contrast';
import { palette } from '../../src/theme/palettes';
import { useThemeSettings } from '../../src/theme/settings';
import { useHints } from '../../src/features/hints';
import { useTips } from '../../src/state/tips';
import RootLayout from '../../app/_layout';
import Index from '../../app/index';
import SignIn from '../../app/sign-in';
import TabsLayout from '../../app/(tabs)/_layout';
import Settings from '../../app/settings';
import Customize from '../../app/customize';
import PrayerSettingsRoute from '../../app/prayer-settings';
import { settingsText } from '../../src/features/settings/settingsText';
import { usePrayerSettings } from '../../src/features/prayer/settings';

jest.mock('../../src/ui/swift/available', () => ({ swiftUIScreens: () => false }));
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), useFonts: () => [true, null] }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../src/api/supabase', () => ({
  supabase: { auth: { getSession: jest.fn(), onAuthStateChange: jest.fn(), signOut: jest.fn() } },
}));
jest.mock('../../src/api/client', () => {
  class ApiError extends Error {}
  return { api: jest.fn(), ApiError };
});
jest.mock('../../src/haptics', () => ({ haptics: { select: jest.fn(), warn: jest.fn() } }));

const auth = supabase.auth as unknown as { getSession: jest.Mock; onAuthStateChange: jest.Mock };

async function until<T>(get: () => T): Promise<T> {
  let out!: T;
  await waitFor(() => {
    out = get();
  });
  return out;
}

const routes = {
  _layout: RootLayout,
  index: Index,
  'sign-in': SignIn,
  '(tabs)/_layout': TabsLayout,
  '(tabs)/today': () => null,
  '(tabs)/read': () => null,
  '(tabs)/memorize': () => null,
  'settings': Settings,
  'customize': Customize,
  'account/profile': () => <Text>Profile screen</Text>,
  'account/whats-new': () => <Text>{"What's new screen"}</Text>,
  'account/privacy': () => <Text>Privacy screen</Text>,
  'account/about': () => <Text>About screen</Text>,
  'family/index': () => <Text>Family screen</Text>,
  'family/daily-goal': () => <Text>Daily goal sheet</Text>,
  'reader/settings': () => <Text>Reader settings sheet</Text>,
  'reader/reciter': () => <Text>Reciter list</Text>,
  language: () => <Text>Language screen</Text>,
  'offline-mushaf': () => <Text>Offline screen</Text>,
  'daily-ayah': () => <Text>Daily ayah screen</Text>,
  'prayer-settings': PrayerSettingsRoute,
};


/** Group headings in the order the board shows them. */
const GROUPS: string[] = [
  copy.settingsFilterLook,
  settingsText.groupAccount,
  copy.settingsReading,
  copy.settingsListening,
  settingsText.groupReminders,
  settingsText.groupAbout,
];

let share: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  queryClient.clear();
  useThemeSettings.setState({ family: 'paper', appearance: 'system', glass: 'balanced' });
  auth.getSession.mockResolvedValue({ data: { session: { access_token: 't' } } });
  auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: jest.fn() } } });
  (api as jest.Mock).mockResolvedValue({ learners: [{ id: 'l1', kind: 'self', nickname: 'Omar', ageBand: '18_plus' }] });
  share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
});
afterEach(() => jest.restoreAllMocks());

describe('Settings tab', () => {
  it('leaves no gap for the tab bar, because Settings is pushed above the tabs', async () => {
    await renderRouter(routes, { initialUrl: '/settings' });
    const scroll = await until(() => screen.getByTestId('large-title-scroll'));
    expect(StyleSheet.flatten(scroll.props.contentContainerStyle).paddingBottom).toBe(24);
  });

  it('shows the Look card, then the groups in board order, with the footer', async () => {
    await renderRouter(routes, { initialUrl: '/settings' });
    await until(() => screen.getByText(copy.settingsDailyGoal));
    expect(screen.queryByTestId('share-banner')).toBeNull();
    const headings = screen.getAllByRole('header').map((h) => String(h.props.children)).filter((t) => GROUPS.includes(t));
    expect(headings).toEqual(GROUPS);
    expect(screen.getByTestId('settings-look-preview')).toBeTruthy();
    expect(screen.getByText(settingsText.themeAndColour)).toBeTruthy();
    expect(screen.getByText('English')).toBeTruthy();
    expect(screen.getByText(`${settingsText.footerBy}\n${copy.settingsAppVersionValue(Constants.expoConfig?.version ?? '—')}`)).toBeTruthy();
    // Prayer settings moved to their own screen.
    expect(screen.queryByText(copy.prayerCalculationMethod)).toBeNull();
  });

  it('the filter chips run All, Look, Reading, Listening, Reminders, Family, About', async () => {
    await renderRouter(routes, { initialUrl: '/settings' });
    const order = ['all', 'look', 'reading', 'listening', 'reminders', 'family', 'about'];
    for (const id of order) expect(await until(() => screen.getByTestId(`settings-filter-${id}`))).toBeTruthy();
    const labels = screen.getAllByRole('radio').map((r) => r.props.accessibilityLabel);
    expect(labels.slice(0, 7)).toEqual([
      copy.settingsFilterAll, copy.settingsFilterLook, copy.settingsReading, copy.settingsListening,
      settingsText.chipReminders, settingsText.chipFamily, settingsText.chipAbout,
    ]);
  });

  it('the header has a round Back icon button, not a text link', async () => {
    await renderRouter(routes, { initialUrl: '/settings' });
    const back = await until(() => screen.getByTestId('settings-back'));
    expect(back.props.accessibilityLabel).toBe(settingsText.back);
    expect(screen.queryByText(/‹/)).toBeNull();
  });

  it('the Share app row opens the share sheet with the copy', async () => {
    await renderRouter(routes, { initialUrl: '/settings' });
    await fireEvent.press(await until(() => screen.getByRole('button', { name: copy.settingsShare })));
    await until(() => expect(share).toHaveBeenCalledTimes(1));
    expect(share).toHaveBeenCalledWith({ message: copy.shareMessage });
  });

  it('a dismissed or failed share sheet is not an error', async () => {
    share.mockRejectedValue(new Error('dismissed'));
    await renderRouter(routes, { initialUrl: '/settings' });
    await fireEvent.press(await until(() => screen.getByRole('button', { name: copy.settingsShare })));
    await until(() => expect(share).toHaveBeenCalled());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('omits settings rows that do not have a supported action', async () => {
    await renderRouter(routes, { initialUrl: '/settings' });
    await until(() => screen.getByText(copy.settingsReader));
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

  it('Daily reading goal opens the active learner’s sheet', async () => {
    await renderRouter(routes, { initialUrl: '/settings' });
    await fireEvent.press(await until(() => screen.getByTestId('settings-row-portion')));
    expect(await until(() => screen.getByText('Daily goal sheet'))).toBeTruthy();
    expect(screen).toHavePathname('/family/daily-goal');
    expect(screen).toHaveSearchParams({ id: 'l1' });
  });

  it('Daily reading goal is left out without an active learner', async () => {
    (api as jest.Mock).mockResolvedValue({ learners: [] });
    await renderRouter(routes, { initialUrl: '/settings' });
    await until(() => expect(api).toHaveBeenCalled());
    await until(() => screen.getByText(copy.settingsReader));
    expect(screen.queryByTestId('settings-row-portion')).toBeNull();
  });

  it('Show tips again brings the tips back', async () => {
    useTips.setState({ seen: ['reader'] });
    useHints.getState().stopAll();
    useHints.getState().did('reader.listen');
    await renderRouter(routes, { initialUrl: '/settings' });
    await fireEvent.press(await until(() => screen.getByTestId('settings-row-tips')));
    expect(useTips.getState().seen).toEqual([]);
    expect(useHints.getState()).toMatchObject({ done: [], skips: {}, stopped: false });
  });

  const opens = [
    ['reader', 'Reader settings sheet', '/reader/settings'],
    ['language', 'Language screen', '/language'],
    ['offline', 'Offline screen', '/offline-mushaf'],
    ['reciter', 'Reciter list', '/reader/reciter'],
    ['ayah-of-day', 'Daily ayah screen', '/daily-ayah'],
    ['whats-new', "What's new screen", '/account/whats-new'],
    ['privacy', 'Privacy screen', '/account/privacy'],
    ['acknowledgements', 'About screen', '/account/about'],
    ['account', 'Profile screen', '/account/profile'],
    ['family', 'Family screen', '/family'],
  ] as const;
  for (const [id, text, pathname] of opens) {
    it(`the ${id} row opens ${pathname}`, async () => {
      await renderRouter(routes, { initialUrl: '/settings' });
      await fireEvent.press(await until(() => screen.getByTestId(`settings-row-${id}`)));
      expect(await until(() => screen.getByText(text))).toBeTruthy();
      expect(screen).toHavePathname(pathname);
    });
  }

  it('the filter narrows Settings to one part, and All brings everything back', async () => {
    await renderRouter(routes, { initialUrl: '/settings' });
    await fireEvent.press(await until(() => screen.getByTestId('settings-filter-listening')));
    expect(screen.getAllByText(copy.settingsListening).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(copy.reciter)).toBeTruthy();
    expect(screen.queryByText(copy.settingsReader)).toBeNull();
    expect(screen.queryByText(copy.settingsShare)).toBeNull();
    await fireEvent.press(screen.getByTestId('settings-filter-all'));
    expect(screen.getByText(copy.settingsReader)).toBeTruthy();
    expect(screen.getByText(copy.settingsShare)).toBeTruthy();
  });

  it('Listening opens the reciter list and switches dimming', async () => {
    await renderRouter(routes, { initialUrl: '/settings' });
    const before = useReaderSettings.getState().dimWhilePlaying;
    await fireEvent(await until(() => screen.getByTestId('settings-switch-dim')), 'valueChange', !before);
    expect(useReaderSettings.getState().dimWhilePlaying).toBe(!before);
    useReaderSettings.getState().setDimWhilePlaying(before);
  });

  it('light or dark on the Look card applies at once', async () => {
    await renderRouter(routes, { initialUrl: '/settings' });
    await fireEvent.press(await until(() => screen.getByTestId('settings-look-light')));
    expect(useThemeSettings.getState().appearance).toBe('light');
    await fireEvent.press(screen.getByTestId('settings-look-system'));
    expect(useThemeSettings.getState().appearance).toBe('system');
  });

  it('the Look card names the theme, and switches glass and Mushaf page at once', async () => {
    useThemeSettings.getState().setFamily('lapis');
    await renderRouter(routes, { initialUrl: '/settings' });
    await until(() => screen.getByText(copy.themeLapis));
    await act(async () => useThemeSettings.getState().setColour('#C2185B'));
    expect(screen.getByText('#C2185B')).toBeTruthy();
    await act(async () => useThemeSettings.getState().setFamily('lapis'));
    await fireEvent.press(screen.getByTestId('settings-glass-minimal'));
    expect(useThemeSettings.getState().glass).toBe('minimal');
    await fireEvent.press(screen.getByTestId('settings-paper-warm'));
    expect(useReaderSettings.getState().mushafStyle).toBe('warm');
  });

  it('Prayer times opens its own screen, with a city search in place', async () => {
    usePrayerSettings.getState().setCity('london');
    await renderRouter(routes, { initialUrl: '/settings' });
    await fireEvent.press(await until(() => screen.getByTestId('settings-row-prayer-times')));
    expect(screen).toHavePathname('/prayer-settings');
    expect(await until(() => screen.getByTestId('prayer-settings-back'))).toBeTruthy();
    expect(screen.getByText(copy.prayerCalculationMethod)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('settings-row-prayer-city'));
    await fireEvent.changeText(screen.getByTestId('prayer-city-query'), 'mecca');
    await fireEvent.press(await until(() => screen.getByTestId('prayer-city-mecca')));
    expect(usePrayerSettings.getState().cityId).toBe('mecca');
    expect(screen.queryByTestId('prayer-city-search')).toBeNull();
  });

  it('Customise → Dark → Apply pushes the scheme to UIKit', async () => {
    const scheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
    await renderRouter(routes, { initialUrl: '/settings' });
    await fireEvent.press(await until(() => screen.getByTestId('settings-row-colour')));
    await fireEvent.press(await until(() => screen.getByText('Dark')));
    expect(useThemeSettings.getState().appearance).not.toBe('dark');
    await fireEvent.press(screen.getByRole('button', { name: copy.customizeApply }));
    expect(useThemeSettings.getState().appearance).toBe('dark');
    await until(() => expect(scheme).toHaveBeenLastCalledWith('dark'));
  });

  it('keeps the row and section text readable in both Paper modes', () => {
    for (const dark of [false, true]) {
      const j = palette('paper', dark);
      expect(contrast(j.ink, j.card)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(j.muted, j.card)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(j.soft, j.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(j.goldText, j.card)).toBeGreaterThanOrEqual(3);
    }
  });
});
