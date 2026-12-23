/** On a phone the page being read downloads its font first, and a page already saved never waits. */
import { __resetQcfFontsForTests, ensureQcfFont, prefetchQcfFonts } from '../qcfFont';

const mockDownloads: { page: number; finish: () => void; fail: () => void }[] = [];
const mockSaved = new Set<number>();
const mockRegistered: string[] = [];

jest.mock('expo-font', () => ({
  isLoaded: () => false,
  loadAsync: jest.fn(async (map: Record<string, string>) => { mockRegistered.push(...Object.keys(map)); }),
}));
jest.mock('expo-file-system', () => {
  const pageOf = (path: string) => Number(/p(\d+)\.ttf$/.exec(path)?.[1]);
  class Directory { exists = true; create() {} }
  class File {
    uri: string;
    constructor(_dir: unknown, name: string) { this.uri = `file:///cache/${name}`; }
    get exists() { return mockSaved.has(pageOf(this.uri)); }
    get size() { return this.exists ? 50_000 : 0; }
    get modificationTime() { return this.exists ? Date.now() : null; }
    static downloadFileAsync(url: string, target: File) {
      return new Promise((resolve, reject) => {
        mockDownloads.push({ page: pageOf(url), finish: () => resolve({ uri: target.uri }), fail: () => reject(new Error('offline')) });
      });
    }
  }
  return { Directory, File, Paths: { cache: 'cache' } };
});

const settle = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
const asked = () => mockDownloads.map((d) => d.page);

beforeEach(async () => {
  __resetQcfFontsForTests();
  // Downloads the last test left waiting start now, and are not counted.
  await settle();
  __resetQcfFontsForTests();
  mockDownloads.length = 0;
  mockRegistered.length = 0;
  mockSaved.clear();
});

it('downloads the open page alone, then the next two in turn, then the page before', async () => {
  for (const page of [49, 51, 52]) void ensureQcfFont(page);
  prefetchQcfFonts(50);
  await settle();
  expect(asked()).toEqual([50]);
  mockDownloads[0]!.finish();
  await settle();
  expect(asked()).toEqual([50, 51]);
  mockDownloads[1]!.finish();
  await settle();
  expect(asked()).toEqual([50, 51, 52]);
  mockDownloads[2]!.finish();
  await settle();
  expect(asked()).toEqual([50, 51, 52, 49]);
});

it('opens a saved page at once, even while the open page is still downloading', async () => {
  mockSaved.add(51);
  prefetchQcfFonts(50);
  await settle();
  expect(asked()).toEqual([50]);
  expect(mockRegistered).toEqual(['QCF2P051']);
});

it('lets the next page go when the open page fails', async () => {
  prefetchQcfFonts(50);
  await settle();
  mockDownloads[0]!.fail();
  await settle();
  expect(asked()).toEqual([50, 51]);
});
