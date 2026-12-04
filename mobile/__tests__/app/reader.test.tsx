import { fireEvent, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { renderRouter } from 'expo-router/testing-library';
import { api } from '../../src/api/client';
import type { AudioEngine } from '../../src/audio/engine';
import { setEngine } from '../../src/audio/player';
import RootLayout from '../../app/_layout';
import Reader from '../../app/reader/[chapter]';
import AyahRoute from '../../app/reader/ayah';
import ReaderSettingsRoute from '../../app/reader/settings';
import WordRoute from '../../app/reader/word';
import { isReaderMounted, useReaderPosition } from '../../src/state/readerPosition';
import { waitFor } from '../../src/test-utils/waitFor';

jest.mock('../../src/features/reminders/useReminderSync', () => ({ useReminderSync: jest.fn(), useReminderTaps: jest.fn() }));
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
      getSession: jest.fn(async () => ({ data: { session: { access_token: 't' } } })),
      onAuthStateChange: jest.fn(() => ({ data: { subscription: { unsubscribe: jest.fn() } } })),
    },
  },
}));
jest.mock('../../src/api/client', () => {
  class ApiError extends Error {}
  return { api: jest.fn(), ApiError };
});

const word = (key: string, position: number, text: string, gloss: string) => ({
  position,
  char_type_name: 'word',
  text_uthmani: text,
  translation: { text: gloss },
  transliteration: { text: `tr-${gloss}` },
  audio_url: `https://audio/${key}:${position}.mp3`,
  location: `${key}:${position}`,
});

const responses: Record<string, unknown> = {
  '/v1/content/chapters': {
    chapters: [{ id: 2, name_simple: 'Al-Baqarah', name_arabic: 'البقرة', translated_name: { name: 'The Cow' }, verses_count: 286, bismillah_pre: true }],
  },
  '/v1/content/chapters/2/verses': {
    verses: [1, 2].map((n) => ({
      verse_key: `2:${n}`,
      verse_number: n,
      words: [word(`2:${n}`, 1, n === 1 ? 'الٓمٓ' : 'ذَٰلِكَ', n === 1 ? 'Alif Laam Meem' : 'That')],
      translations: [{ resource_id: 20, text: `Ayah ${n} meaning` }],
    })),
    pagination: { current_page: 1, next_page: null },
  },
  '/v1/me': { learners: [] },
};

async function until<T>(get: () => T): Promise<T> {
  let out!: T;
  await waitFor(() => {
    out = get();
  });
  return out;
}

const routes = {
  _layout: RootLayout,
  'reader/[chapter]': Reader,
  'reader/word': WordRoute,
  'reader/ayah': AyahRoute,
  'reader/settings': ReaderSettingsRoute,
  read: () => <Text>Read list</Text>,
};

const fakeEngine = (): AudioEngine => ({
  load: jest.fn(async () => undefined),
  play: jest.fn(),
  pause: jest.fn(),
  seekTo: jest.fn(async () => undefined),
  setRate: jest.fn(),
  onStatus: () => () => undefined,
  release: jest.fn(),
  showOnLockScreen: jest.fn(),
  hideFromLockScreen: jest.fn(),
});
const wordEngine = fakeEngine();

beforeEach(() => {
  setEngine(fakeEngine(), wordEngine);
  useReaderPosition.setState({ lastReaderPath: null });
  (api as jest.Mock).mockImplementation(async (path: string) => {
    const hit = Object.keys(responses).find((p) => path.split('?')[0] === p);
    return hit ? responses[hit] : {};
  });
});

it('opens a surah with its basmala heading and remembers it', async () => {
  await renderRouter(routes, { initialUrl: '/reader/2' });
  expect(await until(() => screen.getByText('البقرة'))).toBeTruthy();
  expect(await until(() => screen.getByText('Alif Laam Meem'))).toBeTruthy();
  expect(screen.getByText('بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ')).toBeTruthy();
  expect(useReaderPosition.getState().lastReaderPath).toBe('/reader/2');
});

it('opens the word sheet route with the word from the cached verses', async () => {
  await renderRouter(routes, { initialUrl: '/reader/2' });
  // The first tap plays the word and opens it in place; the second opens its sheet.
  await fireEvent.press(await until(() => screen.getByTestId('word-2:2:1')));
  await fireEvent.press(screen.getByTestId('word-2:2:1'));
  expect(await until(() => screen.getByText('tr-That'))).toBeTruthy();
  // The word file is named from the word's location, whatever QF's audio_url says.
  expect(wordEngine.load).toHaveBeenCalledWith('https://audio/wbw/002_002_001.mp3');
  expect(screen.getByText('Word 1 · Ayah 2:2')).toBeTruthy();
});

it('opens the ayah actions route from the ring', async () => {
  await renderRouter(routes, { initialUrl: '/reader/2' });
  await fireEvent.press(await until(() => screen.getByRole('button', { name: 'Ayah 1, actions' })));
  expect(await until(() => screen.getByText('What you can do with this ayah'))).toBeTruthy();
  expect(screen.getByText(/· Ayah 1$/)).toBeTruthy();
  expect(screen.getByText('Play from here')).toBeTruthy();
});

it('registers itself as the mounted reader for its chapter', async () => {
  await renderRouter(routes, { initialUrl: '/reader/2' });
  await until(() => screen.getByText('Alif Laam Meem'));
  expect(isReaderMounted(2)).toBe(true);
  expect(isReaderMounted(3)).toBe(false);
});

it('keeps a bookmarked ayah when the reader opens at it', async () => {
  await renderRouter(routes, { initialUrl: '/reader/2?verse=2' });
  expect(await until(() => screen.getByText('Alif Laam Meem'))).toBeTruthy();
  expect(useReaderPosition.getState().lastReaderPath).toBe('/reader/2?verse=2');
});

it('never fetches chapter 0 for an empty word location', async () => {
  await renderRouter(routes, { initialUrl: '/reader/word?loc=' });
  expect(await until(() => screen.getByText('This word couldn’t be found'))).toBeTruthy();
  const paths = (api as jest.Mock).mock.calls.map((c) => String(c[0]));
  expect(paths.some((p) => p.includes('/chapters/0/'))).toBe(false);
});

it.each(['abc', '0', '115', '2.5'])('sends an invalid surah number (%s) back to Read', async (chapter) => {
  (api as jest.Mock).mockClear();
  await renderRouter(routes, { initialUrl: `/reader/${chapter}` });
  expect(await until(() => screen.getByText('Read list'))).toBeTruthy();
  expect(screen).toHavePathname('/read');
  const paths = (api as jest.Mock).mock.calls.map((c) => String(c[0]));
  expect(paths.some((p) => p.includes('/verses'))).toBe(false);
});
