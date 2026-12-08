import * as Font from 'expo-font';
import { isIntactFont } from '../fontIntegrity';
import { __resetQcfFontsForTests, ensureQcfFont, getQcfFontStatus } from '../qcfFont';

/** Builds a tiny but valid sfnt file: a header, a table directory and tables with correct checksums. */
function makeFont(tables: Record<string, number[]> = { cmap: [1, 2, 3, 4, 5], head: [0, 1, 0, 0, 0, 0, 0, 0, 9, 9, 9, 9, 7], glyf: [8, 8, 8, 8, 8, 8, 8, 8] }): Uint8Array {
  const tags = Object.keys(tables);
  let offset = 12 + tags.length * 16;
  const out: number[] = [0, 1, 0, 0, 0, tags.length, 0, 0, 0, 0, 0, 0];
  const body: number[] = [];
  for (const tag of tags) {
    const data = tables[tag]!;
    const padded = [...data];
    while (padded.length % 4) padded.push(0);
    let sum = 0;
    for (let i = 0; i < padded.length; i += 4) {
      if (tag === 'head' && i === 8) continue;
      sum = (sum + (((padded[i]! << 24) | (padded[i + 1]! << 16) | (padded[i + 2]! << 8) | padded[i + 3]!) >>> 0)) >>> 0;
    }
    const be = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
    out.push(...[...tag].map((c) => c.charCodeAt(0)), ...be(sum), ...be(offset), ...be(data.length));
    body.push(...padded);
    offset += padded.length;
  }
  return new Uint8Array([...out, ...body]);
}

const mockBytes = new Map<string, Uint8Array>();
const mockDeleted: string[] = [];
let mockNextDownload: Uint8Array | null = null;

jest.mock('expo-font', () => ({
  isLoaded: jest.fn(() => false),
  loadAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-file-system', () => ({
  Paths: { cache: '/tmp/test-cache' },
  Directory: class {
    exists = true;
    uri: string;
    constructor(...parts: string[]) { this.uri = parts.join('/'); }
    create() {}
  },
  File: class {
    uri: string;
    modificationTime = 0;
    constructor(dir: { uri: string }, name: string) { this.uri = `${dir.uri}/${name}`; }
    get exists() { return mockBytes.has(this.uri); }
    get size() { return mockBytes.get(this.uri)?.length ?? 0; }
    async bytes() { return mockBytes.get(this.uri) ?? new Uint8Array(); }
    delete() { mockDeleted.push(this.uri); mockBytes.delete(this.uri); }
    static downloadFileAsync: jest.Mock = jest.fn(async (_url: string, target: { uri: string }) => {
      if (mockNextDownload) mockBytes.set(target.uri, mockNextDownload);
      return { uri: target.uri };
    });
  },
}));

const big = () => makeFont({ cmap: [1, 2, 3, 4, 5], head: [0, 1, 0, 0, 0, 0, 0, 0, 9, 9, 9, 9, 7], glyf: Array.from({ length: 2000 }, (_, i) => i % 251) });
const saved = (page: number) => `/tmp/test-cache/qcf-v2/p${page}.ttf`;

beforeEach(() => {
  __resetQcfFontsForTests();
  jest.clearAllMocks();
  mockBytes.clear();
  mockDeleted.length = 0;
  mockNextDownload = null;
});

describe('isIntactFont', () => {
  it('accepts a whole font', () => {
    expect(isIntactFont(makeFont())).toBe(true);
  });

  it('rejects a file that was cut short', () => {
    const font = makeFont();
    expect(isIntactFont(font.slice(0, font.length - 5))).toBe(false);
    expect(isIntactFont(font.slice(0, 20))).toBe(false);
    expect(isIntactFont(new Uint8Array())).toBe(false);
  });

  it('rejects a file with one changed bit in a table', () => {
    const font = makeFont();
    font[font.length - 2]! ^= 1;
    expect(isIntactFont(font)).toBe(false);
  });

  it('rejects something that is not a font at all, such as an error page', () => {
    expect(isIntactFont(new Uint8Array([...'<!DOCTYPE html><html>'].map((c) => c.charCodeAt(0))))).toBe(false);
  });
});

describe('page fonts are checked before they draw the Quran', () => {
  it('loads a downloaded font that is whole', async () => {
    mockNextDownload = big();
    await expect(ensureQcfFont(40)).resolves.toBe(true);
    expect(Font.loadAsync).toHaveBeenCalledTimes(1);
  });

  it('refuses a damaged download, removes it, and leaves the page on the stand-in face', async () => {
    const font = big();
    font[font.length - 9]! ^= 4;
    mockNextDownload = font;
    await expect(ensureQcfFont(41)).resolves.toBe(false);
    expect(Font.loadAsync).not.toHaveBeenCalled();
    expect(getQcfFontStatus(41)).toBe('error');
    expect(mockDeleted).toContain(saved(41));
  });

  it('replaces a saved font that has gone bad with a fresh download', async () => {
    const bad = big();
    bad[bad.length - 9]! ^= 4;
    mockBytes.set(saved(42), bad);
    mockNextDownload = big();
    await expect(ensureQcfFont(42)).resolves.toBe(true);
    expect(isIntactFont(mockBytes.get(saved(42))!)).toBe(true);
  });

  it('uses a saved font that is whole without downloading again', async () => {
    mockBytes.set(saved(43), big());
    await expect(ensureQcfFont(43)).resolves.toBe(true);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    expect(require('expo-file-system').File.downloadFileAsync).not.toHaveBeenCalled();
  });
});
