import { fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { Appearance, Share, Text } from 'react-native';
import { waitFor } from '../../src/test-utils/waitFor';
import { api } from '../../src/api/client';
import { queryClient } from '../../src/api/queryClient';
import { supabase } from '../../src/api/supabase';
import { copy } from '../../src/copy';
import { contrast } from '../../src/theme/contrast';
import { palette } from '../../src/theme/palettes';
import { useThemeSettings } from '../../src/theme/settings';
import RootLayout from '../../app/_layout';
import Index from '../../app/index';
import SignIn from '../../app/sign-in';
import TabsLayout from '../../app/(tabs)/_layout';
import Settings from '../../app/(tabs)/settings';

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
  '(tabs)/settings': Settings,
  'account/profile': () => <Text>Profile screen</Text>,
  'account/whats-new': () => <Text>{"What's new screen"}</Text>,
  'account/privacy': () => <Text>Privacy screen</Text>,
  'account/about': () => <Text>About screen</Text>,
  'family/index': () => <Text>Family screen</Text>,
  'family/daily-goal': () => <Text>Daily goal sheet</Text>,
  'reader/settings': () => <Text>Reader settings sheet</Text>,
};

const ROWS: string[] = [
  copy.settingsReader, copy.settingsDailyGoal, copy.settingsCounter, copy.settingsCompletion,
  copy.settingsNotifications, copy.settingsDownloads, copy.settingsLanguage,
  copy.settingsTheme, copy.settingsMode, copy.settingsReduceGlass,
  copy.settingsFeedback, copy.settingsContact,
  copy.settingsRate, copy.settingsShare, copy.settingsWhatsNew, copy.settingsPrivacy, copy.settingsTerms, copy.settingsAcknowledgements,
  copy.settingsProfile, copy.settingsFamily,
];
const SECTIONS: string[] = [copy.settingsReading, copy.settingsCommunity, copy.settingsAboutGroup, copy.settingsProfileGroup];

let share: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  queryClient.clear();
  useThemeSettings.setState({ family: 'paper', appearance: 'system', reduceGlass: false });
  auth.getSession.mockResolvedValue({ data: { session: { access_token: 't' } } });
  auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: jest.fn() } } });
  (api as jest.Mock).mockResolvedValue({ learners: [{ id: 'l1', kind: 'self', nickname: 'Omar', ageBand: '18_plus' }] });
  share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
});
afterEach(() => jest.restoreAllMocks());

/** Every rendered string, in tree order. */
const texts = () =>
  screen.getAllByText(/.+/).map((e) => (Array.isArray(e.props.children) ? e.props.children.join('') : String(e.props.children)));

describe('Settings tab', () => {
  it('shows the banner, the four groups and every row in order', async () => {
    await renderRouter(routes, { initialUrl: '/settings' });
    await until(() => screen.getByTestId('share-banner'));
    expect(screen.getByText(copy.shareBannerTitle)).toBeTruthy();
    expect(screen.getByText(copy.shareBannerBody)).toBeTruthy();
    const all = texts();
    const seen = all.filter((t) => ROWS.includes(t) || SECTIONS.includes(t));
    const expected = [
      copy.settingsReading, ...ROWS.slice(0, 10),
      copy.settingsCommunity, ...ROWS.slice(10, 12),
      copy.settingsAboutGroup, ...ROWS.slice(12, 18),
      copy.settingsProfileGroup, ...ROWS.slice(18),
    ];
    expect(seen).toEqual(expected);
    expect(screen.getByText(`${copy.settingsLanguageHint} · ${copy.comingSoon}`)).toBeTruthy();
    expect(screen.getByText(copy.settingsReaderHint)).toBeTruthy();
  });

  it('Share in the banner and the Share app row open the share sheet with the copy', async () => {
    await renderRouter(routes, { initialUrl: '/settings' });
    await fireEvent.press(await until(() => screen.getByRole('button', { name: copy.shareButton })));
    await fireEvent.press(screen.getByRole('button', { name: copy.settingsShare }));
    await until(() => expect(share).toHaveBeenCalledTimes(2));
    expect(share).toHaveBeenCalledWith({ message: copy.shareMessage });
  });

  it('a dismissed or failed share sheet is not an error', async () => {
    share.mockRejectedValue(new Error('dismissed'));
    await renderRouter(routes, { initialUrl: '/settings' });
    await fireEvent.press(await until(() => screen.getByRole('button', { name: copy.shareButton })));
    await until(() => expect(share).toHaveBeenCalled());
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByTestId('share-banner')).toBeTruthy();
  });

  it('coming-soon rows are not buttons and read "…, Coming soon"', async () => {
    await renderRouter(routes, { initialUrl: '/settings' });
    await until(() => screen.getByTestId('share-banner'));
    for (const label of [copy.settingsNotifications, copy.settingsDownloads, copy.settingsLanguage, copy.settingsFeedback, copy.settingsContact, copy.settingsRate, copy.settingsTerms]) {
      expect(screen.queryByRole('button', { name: new RegExp(`^${label}`) })).toBeNull();
      expect(screen.getByLabelText(new RegExp(`^${label}, .*${copy.comingSoon}$`))).toBeTruthy();
    }
  });

  it('Reading counter and Qur’an completion show the live numbers and open Read', async () => {
    (api as jest.Mock).mockImplementation(async (url: string) =>
      url.endsWith('/reading/stats')
        ? { ayat_read: 748, points: 1230, seconds: 0, chapters: [] }
        : { learners: [{ id: 'l1', kind: 'self', nickname: 'Omar', ageBand: '18_plus' }] },
    );
    await renderRouter(routes, { initialUrl: '/settings' });
    const counter = await until(() => screen.getByRole('button', { name: `${copy.settingsCounter}, 1.2k${copy.pointsSuffix}` }));
    expect(screen.getByRole('button', { name: `${copy.settingsCompletion}, 12% · ${copy.ofAyat(748, 6236)}` })).toBeTruthy();
    await fireEvent.press(counter);
    expect(screen).toHavePathname('/read');
  });

  it('Daily reading goal opens the active learner’s sheet', async () => {
    await renderRouter(routes, { initialUrl: '/settings' });
    await fireEvent.press(await until(() => screen.getByRole('button', { name: copy.settingsDailyGoal })));
    expect(await until(() => screen.getByText('Daily goal sheet'))).toBeTruthy();
    expect(screen).toHavePathname('/family/daily-goal');
    expect(screen).toHaveSearchParams({ id: 'l1' });
  });

  it('Daily reading goal is inert without an active learner', async () => {
    (api as jest.Mock).mockResolvedValue({ learners: [] });
    await renderRouter(routes, { initialUrl: '/settings' });
    await until(() => screen.getByTestId('share-banner'));
    await until(() => expect(api).toHaveBeenCalled());
    expect(screen.getByText(copy.settingsDailyGoal)).toBeTruthy();
    expect(screen.queryByRole('button', { name: copy.settingsDailyGoal })).toBeNull();
  });

  const opens = [
    [`${copy.settingsReader}, ${copy.settingsReaderHint}`, 'Reader settings sheet', '/reader/settings'],
    [copy.settingsWhatsNew, "What's new screen", '/account/whats-new'],
    [copy.settingsPrivacy, 'Privacy screen', '/account/privacy'],
    [copy.settingsAcknowledgements, 'About screen', '/account/about'],
    [`${copy.settingsProfile}, ${copy.settingsProfileHint}`, 'Profile screen', '/account/profile'],
    [copy.settingsFamily, 'Family screen', '/family'],
  ] as const;
  for (const [name, text, pathname] of opens) {
    it(`${name} opens ${pathname}`, async () => {
      await renderRouter(routes, { initialUrl: '/settings' });
      await fireEvent.press(await until(() => screen.getByRole('button', { name })));
      expect(await until(() => screen.getByText(text))).toBeTruthy();
      expect(screen).toHavePathname(pathname);
    });
  }

  it('Appearance → Dark pushes the scheme to UIKit', async () => {
    const scheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
    await renderRouter(routes, { initialUrl: '/settings' });
    await fireEvent.press(await until(() => screen.getByText('Dark')));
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
