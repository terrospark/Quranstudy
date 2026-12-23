import { Platform } from 'react-native';
import { __resetQcfFontsForTests, ensureQcfFont, prefetchQcfFonts } from '../qcfFont';

/** In a browser the page being read gets its font before its neighbours start theirs. */
const mockStarted: number[] = [];
const mockEnd = new Map<number, { ok: () => void; fail: () => void }>();
jest.mock('expo-font', () => ({ isLoaded: () => false, loadAsync: jest.fn() }));
jest.mock('../qcfWebCache', () => ({
  saveDataOrSlow: () => false,
  loadQcfFontOnWeb: (family: string) =>
    new Promise<void>((resolve, reject) => {
      const page = Number(family.slice(-3));
      mockStarted.push(page);
      mockEnd.set(page, { ok: resolve, fail: () => reject(new Error('offline')) });
    }),
}));

const settle = async () => {
  for (let turn = 0; turn < 10; turn += 1) await Promise.resolve();
};
const os = Platform.OS;

beforeEach(async () => {
  jest.useFakeTimers();
  Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
  __resetQcfFontsForTests();
  // Downloads the last test left waiting start now, and are not counted.
  await settle();
  __resetQcfFontsForTests();
  mockStarted.length = 0;
  mockEnd.clear();
});
afterEach(() => {
  jest.useRealTimers();
  Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
});

it('starts the open page alone, even when its neighbours asked first', async () => {
  void ensureQcfFont(49);
  void ensureQcfFont(51);
  prefetchQcfFonts(50);
  await settle();
  expect(mockStarted).toEqual([50]);
  mockEnd.get(50)!.ok();
  await settle();
  expect([...mockStarted].sort()).toEqual([49, 50, 51, 52]);
});

it('lets a page start at once when the reader turns to it', async () => {
  prefetchQcfFonts(50);
  await settle();
  prefetchQcfFonts(51);
  await settle();
  expect(mockStarted).toEqual([50, 51]);
});

it('does not keep the others waiting on a failed or stalled download', async () => {
  prefetchQcfFonts(50);
  await settle();
  mockEnd.get(50)!.fail();
  await settle();
  expect(mockStarted).toHaveLength(4);

  prefetchQcfFonts(200);
  await settle();
  expect(mockStarted).toHaveLength(5);
  jest.advanceTimersByTime(8000);
  await settle();
  expect(mockStarted).toHaveLength(8);
});

it('loads a page straight away when no page is open', async () => {
  void ensureQcfFont(1);
  await settle();
  expect(mockStarted).toEqual([1]);
});
