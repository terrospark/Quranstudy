import { act, fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter, type RenderRouterResult } from 'expo-router/testing-library';
import { StyleSheet, Text } from 'react-native';
import { useWelcome } from '../../src/state/welcome';
import RootLayout from '../../app/_layout';
import TabsLayout from '../../app/(tabs)/_layout';
import Settings from '../../app/settings';
import Family from '../../app/family/index';
import Remove from '../../app/family/remove';
import Index from '../../app/index';
import SearchTab from '../../app/(tabs)/search/index';
import SearchLayout from '../../app/(tabs)/search/_layout';
import SignIn from '../../app/sign-in';
import { api } from '../../src/api/client';
import { queryClient } from '../../src/api/queryClient';
import { usePlayer } from '../../src/audio/player';
import { useLearner } from '../../src/state/learner';
import { supabase } from '../../src/api/supabase';
import { ProfileButton } from '../../src/ui/ProfileButton';
import { waitFor } from '../../src/test-utils/waitFor';

let mockWidth = 390;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 844, scale: 2, fontScale: 1 }),
}));
jest.mock('expo-font', () => ({
  ...jest.requireActual('expo-font'),
  useFonts: () => [true, null],
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../src/api/supabase', () => ({
  supabase: {
    auth: {
      getSession: jest.fn(),
      onAuthStateChange: jest.fn(),
      signInWithPassword: jest.fn(),
      signOut: jest.fn(),
    },
  },
}));
jest.mock('../../src/api/client', () => {
  class ApiError extends Error {}
  return { api: jest.fn(), ApiError };
});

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
  '(tabs)/today': () => (
    <>
      <Text>Today screen</Text>
      <ProfileButton />
    </>
  ),
  '(tabs)/read': () => <Text>Read screen</Text>,
  '(tabs)/memorize': () => <Text>Memorize screen</Text>,
  'settings': Settings,
  '(tabs)/search/_layout': SearchLayout,
  '(tabs)/search/index': SearchTab,
  'reader/[chapter]': () => <Text>Reader screen</Text>,
  'family/index': Family,
  'family/[id]': () => <Text>Profile screen</Text>,
  'family/remove': Remove,
};

/** Route names anywhere in the navigation state, outermost first. */
const stackNames = (r: RenderRouterResult) => {
  const names: string[] = [];
  const walk = (n: unknown) => {
    const node = n as { routes?: { name: string; state?: unknown }[] };
    node.routes?.forEach((x) => {
      names.push(x.name);
      if (x.state) walk(x.state);
    });
  };
  walk(r.getRouterState());
  return names;
};

/** The root stack's route names, bottom to top (under expo-router's own `__root`). */
const rootStack = (r: RenderRouterResult) => {
  type Node = { routes?: { name: string; state?: Node }[] };
  const top = r.getRouterState() as Node;
  const root = top.routes?.[0]?.name === '__root' ? top.routes[0].state : top;
  return (root?.routes ?? []).map((x) => x.name);
};

beforeEach(() => {
  mockWidth = 390;
  useWelcome.setState({ done: true });
  jest.clearAllMocks();
  queryClient.clear();
  auth.getSession.mockResolvedValue({ data: { session: { access_token: 't' } } });
  auth.onAuthStateChange.mockImplementation(() => ({ data: { subscription: { unsubscribe: jest.fn() } } }));
  (api as jest.Mock).mockResolvedValue({
    learners: [{ id: 'l1', kind: 'self', displayName: 'Omar', ageBand: '18_plus', level: 'reads_fluently' }],
  });
});

describe('four-tab navigation', () => {
  it('/settings opens Settings as a stack screen above the tabs and /family opens Family above it, each with Back', async () => {
    const r = await renderRouter(routes, { initialUrl: '/today' });
    await until(() => screen.getByText('Today screen'));

    // The profile button pushes Settings above the tabs, without a second tabs navigator.
    await fireEvent.press(await until(() => screen.getByRole('button', { name: 'Profile and settings' })));
    await until(() => screen.getByRole('button', { name: 'Your account, Sign-in, your data, delete account' }));
    expect(screen).toHavePathname('/settings');
    expect(rootStack(r)).toEqual(['(tabs)', 'settings']);
    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Done' })).toBeNull();

    await act(async () => router.push('/family'));
    await until(() => expect(screen).toHavePathname('/family'));
    // Omar has no child, so nothing here offers to add a family profile.
    expect(screen.queryByText('Add family profile')).toBeNull();
    expect(rootStack(r)).toEqual(['(tabs)', 'settings', 'family/index']);

    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    await until(() => screen.getByRole('button', { name: 'Your account, Sign-in, your data, delete account' }));
    expect(screen).toHavePathname('/settings');
    expect(rootStack(r)).toEqual(['(tabs)', 'settings']);

    // Back from Settings returns to the tab it was opened from.
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    await until(() => screen.getByText('Today screen'));
    expect(rootStack(r)).toEqual(['(tabs)']);
  });

  it('/memorize still opens the Practice tab', async () => {
    const r = await renderRouter(routes, { initialUrl: '/memorize' });
    await until(() => screen.getByText('Memorize screen'));
    expect(screen).toHavePathname('/memorize');
    expect(rootStack(r)).toEqual(['(tabs)']);
  });

  it('signed-in screens stay unreachable for a guest', async () => {
    auth.getSession.mockResolvedValue({ data: { session: null } });
    for (const url of ['/family', '/memorize']) {
      const r = await renderRouter(routes, { initialUrl: url });
      await until(() => expect(stackNames(r)).toContain('(tabs)'));
      const names = stackNames(r);
      for (const hidden of ['family/index']) {
        expect(names).not.toContain(hidden);
      }
      expect(screen.queryByText('Add family profile')).toBeNull();
    }
  });

  it('Settings has a Family row that opens /family', async () => {
    const r = await renderRouter(routes, { initialUrl: '/settings' });
    await fireEvent.press(await until(() => screen.getByRole('button', { name: 'Family, Learners, Daily Portion, Quran Lock' })));
    await until(() => expect(screen).toHavePathname('/family'));
    expect(rootStack(r)).toEqual(['settings', 'family/index']);
  });

  it('the /search deep link opens the Search tab under the system tab bar', async () => {
    const glass = jest.requireMock('expo-glass-effect').isLiquidGlassAvailable as jest.Mock;
    glass.mockReturnValue(true);
    try {
      await renderRouter(routes, { initialUrl: '/search' });
      await until(() => screen.getByText('Search for a word, phrase, or surah name.'));
    } finally {
      glass.mockReturnValue(false);
    }
  });

  it('the /search deep link opens Search on a phone with the floating bar', async () => {
    const r = await renderRouter(routes, { initialUrl: '/search' });
    await until(() => screen.getByText('Search for a word, phrase, or surah name.'));
    expect(screen).toHavePathname('/search');
    expect(rootStack(r)).toEqual(['(tabs)']);
    // The floating bar draws over this screen too, so its last result must clear it: 36 + 68 + 12.
    expect(StyleSheet.flatten(screen.getByTestId('search-scroll').props.contentContainerStyle).paddingBottom).toBe(116);
  });

  it('the /search deep link opens Search on a tablet', async () => {
    mockWidth = 1194;
    const r = await renderRouter(routes, { initialUrl: '/search' });
    await until(() => screen.getByText('Search for a word, phrase, or surah name.'));
    expect(screen).toHavePathname('/search');
    expect(rootStack(r)).toEqual(['(tabs)']);
  });

  it('shows the selected QF translation with Arabic and navigates without playback', async () => {
    const arabic = 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ';
    // A stand-in word: what matters is that the Mushaf's word is drawn, not the search service's text.
    const word = 'printed-word';
    const translation = 'In the name of Allah, the Most Compassionate, Most Merciful.';
    (api as jest.Mock).mockImplementation(async (path: string) => {
      if (path.startsWith('/v1/content/chapters')) return { chapters: [] };
      if (path.startsWith('/v1/search?')) {
        return {
          pagination: { currentPage: 1, nextPage: null, perPage: 30, totalPages: 1, totalRecords: 1 },
          result: { verses: [{ resultType: 'ayah', key: '1:1', name: arabic, isArabic: true }] },
        };
      }
      if (path.startsWith('/v1/content/verses/1:1')) {
        return {
          verse: {
            id: 1,
            verse_key: '1:1',
            verse_number: 1,
            text_uthmani: arabic,
            page_number: 1,
            juz_number: 1,
            hizb_number: 1,
            words: [{ id: 1, position: 1, char_type_name: 'word', location: '1:1:1', text_uthmani: word }],
            translations: [{ resource_id: 20, text: translation }],
          },
        };
      }
      return { learners: [{ id: 'l1', kind: 'self', displayName: 'Omar', ageBand: '18_plus', level: 'reads_fluently' }] };
    });
    usePlayer.setState({ chapter: 0, playing: false });
    mockWidth = 1194; // A tablet's tab bar opens Search from a link.

    await renderRouter(routes, { initialUrl: '/search?q=mercy' });
    await until(() => screen.getByText(translation));
    expect(screen.getByTestId('mushaf-ayah-1:1')).toBeTruthy();
    expect(screen.getByText(word)).toBeTruthy();
    expect(screen.queryByText(arabic)).toBeNull();
    expect(api).toHaveBeenCalledWith(
      '/v1/content/verses/1:1?language=en&translations=20',
      expect.objectContaining({ signal: expect.anything() }),
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Rank 1, Surah 1, ayah 1' }));
    expect(screen).toHavePathname('/reader/1');
    expect(usePlayer.getState().playing).toBe(false);
  });

  it('opening Settings from the avatar on Surahs leaves a single tab shell', async () => {
    const r = await renderRouter(
      { ...routes, '(tabs)/today': () => <Text>Today screen</Text>, '(tabs)/read': () => <ProfileButton /> },
      { initialUrl: '/read' },
    );
    await fireEvent.press(await until(() => screen.getByRole('button', { name: 'Profile and settings' })));
    await until(() => screen.getByRole('button', { name: 'Your account, Sign-in, your data, delete account' }));
    expect(screen).toHavePathname('/settings');
    expect(rootStack(r)).toEqual(['(tabs)', 'settings']);
    expect(stackNames(r).filter((n) => n === '(tabs)')).toHaveLength(1);
  });
});

describe('removing a child', () => {
  const adult = { id: 'l1', kind: 'self', nickname: 'Omar', ageBand: '18_plus', level: 'reads_fluently' };
  const child = {
    id: 'l2',
    kind: 'child',
    nickname: 'Yusuf',
    ageBand: 'under_13',
    level: 'learning_letters',
  };
  let removed: boolean;

  beforeEach(() => {
    removed = false;
    (api as jest.Mock).mockImplementation(async (path: string, opts?: { method?: string }) => {
      if (opts?.method === 'DELETE' && path === '/v1/learners/l2') {
        removed = true;
        return undefined;
      }
      return { learners: removed ? [adult] : [adult, child] };
    });
  });

  /** Opens the child's profile and its remove sheet from where the router is now, then removes. */
  async function removeYusuf() {
    await act(async () => router.push('/family/l2'));
    await until(() => screen.getByText('Profile screen'));
    await act(async () => router.push({ pathname: '/family/remove', params: { id: 'l2' } }));
    const input = await until(() => screen.getByLabelText('Type the nickname to confirm'));
    await fireEvent.changeText(input, 'Yusuf');
    await fireEvent.press(screen.getByRole('button', { name: 'Remove Yusuf' }));
    await waitFor(() => expect(removed).toBe(true));
  }

  it('opened from Family, it closes the sheet and the profile and lands on Family', async () => {
    const r = await renderRouter(routes, { initialUrl: '/settings' });
    await act(async () => router.push('/family'));
    await until(() => screen.getByText('Add family profile'));
    await removeYusuf();
    await waitFor(() => expect(rootStack(r)).toEqual(['settings', 'family/index']));
    expect(screen).toHavePathname('/family');
    expect(stackNames(r)).not.toContain('family/[id]');

    // Back leaves Family for the Settings tab it came from, not the removed profile.
    expect(router.canGoBack()).toBe(true);
    await act(async () => router.back());
    await waitFor(() => expect(rootStack(r)).toEqual(['settings']));
    expect(screen).toHavePathname('/settings');
  });

  it('opened from Today, it lands back on Today with no stale profile', async () => {
    useLearner.setState({ learnerId: 'l2' });
    const stop = jest.fn();
    usePlayer.setState({ chapter: 2, playing: true, stop });
    const r = await renderRouter(routes, { initialUrl: '/today' });
    await until(() => screen.getByText('Today screen'));
    await removeYusuf();
    await waitFor(() => expect(rootStack(r)).toEqual(['(tabs)']));
    expect(screen).toHavePathname('/today');
    const names = stackNames(r);
    expect(names).not.toContain('family/[id]');
    expect(names).not.toContain('family/index');
    // The active child is gone: the adult takes over and playback stops.
    expect(useLearner.getState().learnerId).toBe('l1');
    expect(stop).toHaveBeenCalled();
  });
});
