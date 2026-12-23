import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Script } from '../../features/reader/readerSettings';
import { qcfFontUrl } from '../../features/reader/qcfFont';
import { qcfFontBytes } from '../../features/reader/qcfWebCache';
import { fonts } from '../../theme/fonts';
import { mushafFonts } from '../../theme/mushafFonts';

/** public/boot.js, run as a browser would run it, with the build's file names filled in. */
const source = readFileSync(join(__dirname, '../../../public/boot.js'), 'utf8');
const early = { code: ['/layout.js', '/reader.js'], fonts: Object.fromEntries(Object.keys(fonts).map((name) => [name, `/${name}.ttf`])) };

type Page = { jariyaPageFont?: { url: string; bytes: Promise<ArrayBuffer | null> } };

function open(address: string, saved: unknown, options: { kept?: boolean; built?: boolean; answer?: () => Promise<unknown> } = {}) {
  const url = new URL(address, 'https://jariya.example');
  const asked: { as: string; href: string }[] = [];
  const fetched: string[] = [];
  const page: Page & { caches: unknown } = { caches: { match: async () => (options.kept ? {} : undefined) } };
  const text = options.built === false ? source : source.replace('var EARLY = null;', `var EARLY = ${JSON.stringify(early)};`);
  new Function('window', 'document', 'location', 'localStorage', 'caches', 'fetch', 'setTimeout', text)(
    page,
    { createElement: () => ({}), head: { appendChild: (link: { as: string; href: string }) => asked.push(link) } },
    url,
    { getItem: () => (saved === undefined ? null : JSON.stringify({ state: saved, version: 1 })) },
    page.caches,
    (href: string) => {
      fetched.push(href);
      return options.answer ? options.answer() : Promise.resolve({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
    },
    () => 0,
  );
  const files = (as: string) => asked.filter((link) => link.as === as).map((link) => link.href);
  return { code: files('script'), fonts: files('font'), fetched, page };
}
const mushaf = { layout: 'mushaf', mushafMotion: 'pages', script: 'uthmani', tajweed: false };

it.each(['uthmani', 'naskh', 'imlaei', 'indopak'] as Script[])('asks early for exactly the faces the %s Mushaf waits for', (script) => {
  for (const print of [undefined, 'indopak16']) {
    const got = open(`/reader/2?page=50${print ? `&print=${print}` : ''}`, { ...mushaf, script });
    expect([...got.fonts].sort()).toEqual(mushafFonts(script, print).map((name) => `/${name}.ttf`).sort());
    expect(got.code).toEqual(early.code);
  }
});

it("starts the open page's own font from the app's address for it", async () => {
  const got = open('/reader/2?page=50', mushaf);
  expect((await got.page.jariyaPageFont!.bytes)!.byteLength).toBe(8);
  expect(got.fetched).toEqual([qcfFontUrl(50)]);
  expect(got.page.jariyaPageFont!.url).toBe(qcfFontUrl(50));
});

it('does not fetch a page font that is saved, not used, or not a page', async () => {
  const kept = open('/reader/2?page=50', mushaf, { kept: true });
  expect(await kept.page.jariyaPageFont!.bytes).toBeNull();
  expect(kept.fetched).toEqual([]);
  for (const [address, saved] of [
    ['/reader/2?page=50', { ...mushaf, tajweed: true }],
    ['/reader/2?page=50', { ...mushaf, script: 'naskh' }],
    ['/reader/2?page=50&print=indopak16', mushaf],
    ['/reader/2?page=605', mushaf],
    ['/reader/2?page=1.5', mushaf],
    ['/reader/2', mushaf],
  ] as const) expect(open(address, saved).page.jariyaPageFont).toBeUndefined();
});

it('leaves other screens and unbuilt copies alone', () => {
  expect(open('/', mushaf)).toMatchObject({ code: [], fonts: [] });
  expect(open('/reader/2?page=50', mushaf, { built: false })).toMatchObject({ code: [], fonts: [] });
  for (const saved of [undefined, { ...mushaf, layout: 'wordByWord' }, { ...mushaf, mushafMotion: 'scroll' }, { layout: 'freeroam' }]) {
    const got = open('/reader/2?page=50', saved);
    expect(got.code).toEqual(early.code);
    expect(got.fonts).toEqual([]);
  }
});

describe('handing the bytes to the app', () => {
  const holder = globalThis as Page;
  const realFetch = global.fetch;
  afterEach(() => { global.fetch = realFetch; delete holder.jariyaPageFont; });
  const answer = (size: number) => jest.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(size) }) as unknown as Response);

  it('uses them once, for that page only', async () => {
    global.fetch = answer(4);
    holder.jariyaPageFont = { url: qcfFontUrl(50), bytes: Promise.resolve(new ArrayBuffer(8)) };
    expect((await qcfFontBytes(qcfFontUrl(51))).byteLength).toBe(4);
    expect((await qcfFontBytes(qcfFontUrl(50))).byteLength).toBe(8);
    expect((await qcfFontBytes(qcfFontUrl(50))).byteLength).toBe(4);
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it('fetches as usual when the early download failed', async () => {
    global.fetch = answer(4);
    const got = open('/reader/2?page=50', mushaf, { answer: () => Promise.reject(new Error('offline')) });
    holder.jariyaPageFont = got.page.jariyaPageFont;
    expect((await qcfFontBytes(qcfFontUrl(50))).byteLength).toBe(4);
  });
});
