import { act, render } from '@testing-library/react-native';
import * as React from 'react';
import * as ReactJsx from 'react/jsx-runtime';
import * as ReactNative from 'react-native';

type Web = typeof import('../AppFonts.web');
type Settings = typeof import('../../features/reader/readerSettings');

/** Font fetches the test lets through by hand, in the order they were asked for. */
let mockAsked: { name: string; done: () => void; fail: () => void }[];

jest.mock('expo-font', () => ({
  loadAsync: (map: Record<string, unknown>) =>
    new Promise<void>((resolve, reject) => {
      mockAsked.push({ name: Object.keys(map)[0]!, done: resolve, fail: () => reject(new Error('no font')) });
    }),
}));

const { fonts } = jest.requireActual<typeof import('../../theme/fonts')>('../../theme/fonts');
const total = Object.keys(fonts).length;
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });

async function open(path: string, reader: Partial<ReturnType<Settings['useReaderSettings']['getState']>>, name = 'reader/[chapter]') {
  mockAsked = [];
  let web!: Web;
  let settings!: Settings;
  // Fresh font state for each test, on the one copy of React.
  jest.isolateModules(() => {
    jest.doMock('react', () => React);
    jest.doMock('react/jsx-runtime', () => ReactJsx);
    jest.doMock('react-native', () => ReactNative);
    settings = require('../../features/reader/readerSettings');
    web = require('../AppFonts.web');
  });
  const url = new URL(path, 'https://example.test');
  (globalThis as { window: unknown }).window = Object.assign(globalThis.window ?? {}, { location: { pathname: url.pathname, search: url.search } });
  await settings.useReaderSettings.persist.rehydrate();
  settings.useReaderSettings.setState(reader);
  const seen: { first: boolean; all: boolean }[] = [];
  function App() {
    const state = web.useAppFonts();
    seen.push(state);
    return <web.HoldForFonts name={name}><ReactNative.Text>page</ReactNative.Text></web.HoldForFonts>;
  }
  const view = await render(<App />);
  await flush();
  return { view, now: () => seen.at(-1)!, settings };
}

const mushaf = { layout: 'mushaf', mushafMotion: 'pages', script: 'uthmani' } as const;

beforeEach(() => jest.useFakeTimers());
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

it('opens a Mushaf link on its own faces, and only then fetches the others', async () => {
  const { view, now } = await open('/reader/2?page=50', mushaf);
  const own = mockAsked.map((f) => f.name);
  expect(own).toContain('UthmanicHafs');
  expect(own).not.toContain('NotoNastaliqUrdu');
  expect(view.queryByText('page')).toBeNull();
  mockAsked.slice(0, -1).forEach((f) => f.done());
  await flush();
  expect(view.queryByText('page')).toBeNull();
  mockAsked.at(-1)!.done();
  await flush();
  expect(now()).toEqual({ first: true, all: false });
  expect(view.getByText('page')).toBeTruthy();
  expect(view.queryByTestId('font-hold')).toBeNull();
  expect(mockAsked).toHaveLength(total);
});

it('covers the page when the reader changes to a face still on its way', async () => {
  const { view, settings } = await open('/reader/2?page=50', mushaf);
  mockAsked.forEach((f) => f.done());
  await flush();
  await act(async () => { settings.useReaderSettings.setState({ script: 'indopak' }); });
  expect(view.getByTestId('font-hold')).toBeTruthy();
  mockAsked.forEach((f) => f.done());
  await flush();
  expect(view.queryByTestId('font-hold')).toBeNull();
});

it.each([
  ['another screen', '/today', mushaf, '(tabs)'],
  ['the Study layout', '/reader/2', { layout: 'wordByWord' } as const, 'reader/[chapter]'],
])('waits for every face on %s', async (_what, path, reader, name) => {
  const { view, now } = await open(path, reader, name);
  expect(mockAsked).toHaveLength(total);
  mockAsked.slice(1).forEach((f) => f.done());
  await flush();
  expect(now().first).toBe(false);
  expect(view.queryByText('page')).toBeNull();
  mockAsked[0]!.done();
  await flush();
  expect(now()).toEqual({ first: true, all: true });
  expect(view.getByText('page')).toBeTruthy();
});

it('is not held for good by a font that fails or never comes', async () => {
  const failed = await open('/today', mushaf, '(tabs)');
  mockAsked.forEach((f) => f.fail());
  await flush();
  expect(failed.now().all).toBe(true);
  const silent = await open('/reader/2?page=50', mushaf);
  await act(async () => { jest.advanceTimersByTime(12_000); });
  expect(silent.now().all).toBe(true);
  expect(silent.view.getByText('page')).toBeTruthy();
});
