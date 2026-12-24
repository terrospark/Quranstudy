import quranMeta from '../../api/quranMeta.json';
import type { Verse } from '../../api/types';
import { disk } from '../../test-utils/memoryFileSystem';
import { forgetPageIndex, writePage } from '../pageFiles';
import { pagesOfChapter, savedChapter } from '../savedChapter';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-file-system', () => require('../../test-utils/memoryFileSystem'));

const ayah = (chapter: number, n: number) => ({ verseKey: `${chapter}:${n}`, verseNumber: n }) as Verse;
const count = (chapter: number) => quranMeta.chapters[chapter - 1].verses_count;

/** Spreads a surah over its pages; its last page also holds the start of the next surah. */
async function save(chapter: number) {
  const pages = pagesOfChapter(chapter);
  const each = Math.ceil(count(chapter) / pages.length);
  for (const [i, page] of pages.entries()) {
    const ayat: Verse[] = [];
    for (let n = i * each + 1; n <= Math.min((i + 1) * each, count(chapter)); n++) ayat.push(ayah(chapter, n));
    if (i === pages.length - 1) ayat.push(ayah(chapter + 1, 1));
    await writePage(page, 20, ayat);
  }
}

beforeEach(() => {
  disk.clear();
  forgetPageIndex();
});

describe('a surah read from the saved pages', () => {
  it('knows the pages of every surah', () => {
    expect(pagesOfChapter(1)).toEqual([1, 2]);
    expect(pagesOfChapter(2)).toHaveLength(49);
    expect(pagesOfChapter(114)).toEqual([604]);
  });

  it('gives every ayah in order and nothing of the next surah, the start first', async () => {
    await save(2);
    const onStart = jest.fn();
    const verses = await savedChapter(2, 20, undefined, onStart);
    expect(verses?.map((v) => v.verseKey)).toEqual(Array.from({ length: 286 }, (_, i) => `2:${i + 1}`));
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onStart.mock.calls[0][0].length).toBeLessThan(20);
  });

  it('is not used when one of its pages is missing', async () => {
    await save(2);
    disk.delete('cache/qcf-v2/pages/p30_t20.json');
    forgetPageIndex();
    const onStart = jest.fn();
    expect(await savedChapter(2, 20, undefined, onStart)).toBeNull();
    expect(onStart).not.toHaveBeenCalled();
  });

  it('is not used when a page has lost an ayah', async () => {
    await save(2);
    const page = disk.get('cache/qcf-v2/pages/p30_t20.json')!;
    page.content = JSON.stringify((JSON.parse(page.content) as Verse[]).slice(1));
    expect(await savedChapter(2, 20)).toBeNull();
  });

  it('stops when the screen has moved on', async () => {
    await save(2);
    const controller = new AbortController();
    controller.abort();
    expect(await savedChapter(2, 20, controller.signal)).toBeNull();
  });
});
