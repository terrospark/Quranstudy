import { act, fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';
import { api } from '../../src/api/client';
import { supabase } from '../../src/api/supabase';
import type { AudioEngine, EngineStatus } from '../../src/audio/engine';
import { setEngine, usePlayer } from '../../src/audio/player';
import { useLearner } from '../../src/state/learner';
import { useReaderPosition } from '../../src/state/readerPosition';
import { waitFor } from '../../src/test-utils/waitFor';
import RootLayout from '../../app/_layout';
import TabsLayout from '../../app/(tabs)/_layout';
import Family from '../../app/family/index';
import Reader from '../../app/reader/[chapter]';

jest.mock('expo-font', () => ({
  ...jest.requireActual('expo-font'),
  useFonts: () => [true, null],
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../src/api/supabase', () => ({
  supabase: { auth: { getSession: jest.fn(), onAuthStateChange: jest.fn() } },
}));
jest.mock('../../src/api/client', () => {
  class ApiError extends Error {}
  return { api: jest.fn(), ApiError };
});

class FakeEngine implements AudioEngine {
  loads: string[] = [];
  private cb: ((s: EngineStatus) => void) | null = null;
  async load(url: string): Promise<void> {
    this.loads.push(url);
  }
  play(): void {}
  pause(): void {}
  async seekTo(): Promise<void> {}
  setRate(): void {}
  onStatus(cb: (s: EngineStatus) => void): () => void {
    this.cb = cb;
    return () => {
      this.cb = null;
    };
  }
  release(): void {}
  showOnLockScreen(): void {}
  hideFromLockScreen(): void {}
  emit(s: Partial<EngineStatus>): void {
    this.cb?.({ positionMs: 0, playing: true, didJustFinish: false, error: null, ...s });
  }
}

const learner = (id: string, name: string, kind: string) => ({
  id,
  kind,
  nickname: name,
  age_band: kind === 'self' ? '18_plus' : 'under_13',
  level: 'reads_fluently',
  goal: 'memorize',
  child_mode: false,
  avatar_key: null,
});

const responses: Record<string, unknown> = {
  '/v1/content/chapters': {
    chapters: [{ id: 2, name_simple: 'Al-Baqarah', name_arabic: 'البقرة', translated_name: { name: 'The Cow' }, verses_count: 286, bismillah_pre: true }],
  },
  '/v1/content/chapters/2/verses': {
    verses: [1, 2].map((n) => ({
      verse_key: `2:${n}`,
      verse_number: n,
      words: [],
      translations: [{ resource_id: 20, text: `Ayah ${n} meaning` }],
    })),
    pagination: { current_page: 1, next_page: null },
  },
  '/v1/content/recitations/7/chapters/2': {
    audio_files: [1, 2].map((n) => ({ verse_key: `2:${n}`, url: `https://r/2:${n}`, segments: [] })),
    pagination: { current_page: 1, next_page: null },
  },
  '/v1/me': {
    account: { id: 'a1', role: 'learner', display_name: 'Aisha' },
    learners: [learner('l1', 'Aisha', 'self'), learner('l2', 'Yusuf', 'child')],
    consent: { status: 'confirmed' },
    email: 'aisha@example.com',
  },
};

const routes = {
  _layout: RootLayout,
  '(tabs)/_layout': TabsLayout,
  '(tabs)/today': () => <Text>Today screen</Text>,
  '(tabs)/read': () => <Text>Read screen</Text>,
  '(tabs)/memorize': () => <Text>Memorize screen</Text>,
  'family/index': Family,
  'reader/[chapter]': Reader,
};

const auth = supabase.auth as unknown as { getSession: jest.Mock; onAuthStateChange: jest.Mock };
let authEvent: (event: string, session: unknown) => void;
let engine: FakeEngine;

async function until<T>(get: () => T): Promise<T> {
  let out!: T;
  await waitFor(() => {
    out = get();
  });
  return out;
}

/** Opens Al-Baqarah from Today, starts the recitation from the reader's pill, and closes the reader. */
async function playThenClose() {
  await renderRouter(routes, { initialUrl: '/today' });
  await until(() => screen.getByText('Today screen'));
  await act(async () => router.push('/reader/2'));
  // Wait for the recitation list so Play is enabled.
  const play = await until(() => screen.getByRole('button', { name: 'Play recitation', disabled: false }));
  await fireEvent.press(play);
  await until(() => expect(usePlayer.getState()).toMatchObject({ chapter: 2, verseKey: '2:1', playing: true }));
  expect(screen.getByTestId('reader-list')).toBeTruthy();
  // Starting the recitation tucks the top bar away, so bring it back as a reader would before going Back.
  await fireEvent.press(await until(() => screen.getByTestId('reader-header-capsule')));
  await fireEvent.press(await until(() => screen.getByRole('button', { name: 'Back' })));
  await until(() => expect(screen).toHavePathname('/today'));
  // The reader is really gone, so what keeps playing is the player alone.
  await until(() => expect(screen.queryByTestId('reader-list')).toBeNull());
  expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
}

beforeEach(() => {
  jest.clearAllMocks();
  engine = new FakeEngine();
  setEngine(engine, new FakeEngine());
  useReaderPosition.setState({ lastReaderPath: null });
  useLearner.setState({ learnerId: 'l1' });
  auth.getSession.mockResolvedValue({ data: { session: { access_token: 't' } } });
  auth.onAuthStateChange.mockImplementation((cb: (e: string, s: unknown) => void) => {
    authEvent = cb;
    return { data: { subscription: { unsubscribe: jest.fn() } } };
  });
  (api as jest.Mock).mockImplementation(async (path: string) => {
    const hit = Object.keys(responses).find((p) => path.split('?')[0] === p);
    return hit ? responses[hit] : {};
  });
});

it('keeps reciting after the reader closes and shows the pill on Today', async () => {
  await playThenClose();
  expect(usePlayer.getState().playing).toBe(true);
  expect(await until(() => screen.getByRole('button', { name: 'Now playing Al-Baqarah, ayah 1. Open reader' }))).toBeTruthy();
});

it('advances ayah to ayah with the reader gone, then rests on the surah', async () => {
  await playThenClose();
  await act(async () => {
    engine.emit({ positionMs: 0 });
    engine.emit({ didJustFinish: true });
  });
  expect(engine.loads).toEqual(['https://r/2:1', 'https://r/2:2']);
  expect(usePlayer.getState()).toMatchObject({ verseKey: '2:2', playing: true });
  expect(await until(() => screen.getByText('Ayah 2'))).toBeTruthy();
  await act(async () => {
    engine.emit({ positionMs: 0 });
    engine.emit({ didJustFinish: true });
  });
  expect(usePlayer.getState()).toMatchObject({ chapter: 2, verseKey: null, playing: false });
  expect(screen.getByRole('button', { name: 'Now playing Al-Baqarah. Open reader' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy();
});

it('stop hides the pill and stops the player', async () => {
  await playThenClose();
  await fireEvent.press(await until(() => screen.getByRole('button', { name: 'Stop recitation' })));
  expect(usePlayer.getState()).toMatchObject({ chapter: null, playing: false });
  expect(screen.queryByTestId('now-playing')).toBeNull();
});

it('opens the reader at the playing ayah and hides there', async () => {
  await playThenClose();
  await act(async () => {
    engine.emit({ positionMs: 0 });
    engine.emit({ didJustFinish: true });
  });
  await fireEvent.press(await until(() => screen.getByRole('button', { name: 'Now playing Al-Baqarah, ayah 2. Open reader' })));
  await until(() => expect(screen).toHavePathname('/reader/2'));
  expect(screen).toHaveSearchParams({ chapter: '2', verse: '2' });
  expect(usePlayer.getState().playing).toBe(true);
  expect(screen.queryByTestId('now-playing')).toBeNull();
});

it('hides after sign-out', async () => {
  await playThenClose();
  await until(() => screen.getByTestId('now-playing'));
  await act(async () => authEvent('SIGNED_OUT', null));
  expect(usePlayer.getState()).toMatchObject({ chapter: null, playing: false });
  expect(screen.queryByTestId('now-playing')).toBeNull();
});

it('hides when the profile switches, even while paused', async () => {
  await playThenClose();
  await fireEvent.press(await until(() => screen.getByRole('button', { name: 'Pause' })));
  expect(usePlayer.getState()).toMatchObject({ chapter: 2, playing: false });
  await act(async () => router.navigate('/family'));
  await fireEvent.press(await until(() => screen.getByRole('button', { name: 'Yusuf' })));
  expect(useLearner.getState().learnerId).toBe('l2');
  expect(usePlayer.getState()).toMatchObject({ chapter: null, playing: false });
  expect(screen.queryByTestId('now-playing')).toBeNull();
});
