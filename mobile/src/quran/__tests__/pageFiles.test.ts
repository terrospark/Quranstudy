import { disk, phone } from '../../test-utils/memoryFileSystem';
import { forgetPageIndex, PAGE_MAX_AGE_MS, PAGE_REFRESH_MS, pagesOlderThan, readPage, removeOtherTranslations, writePage } from '../pageFiles';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-file-system', () => require('../../test-utils/memoryFileSystem'));

const DAY = 24 * 60 * 60 * 1000;
const path = (name: string) => `cache/qcf-v2/pages/${name}`;
const age = (name: string, days: number) => {
  disk.get(path(name))!.modified = Date.now() - days * DAY;
  forgetPageIndex();
};
const ayat = [{ verseKey: '1:1' }];

beforeEach(() => {
  disk.clear();
  phone.full = false;
  forgetPageIndex();
});

describe('the pages saved on the phone', () => {
  it('gives back exactly what was saved, and leaves no part file behind', async () => {
    expect(await writePage(1, 20, ayat)).toBe(true);
    expect(await readPage(1, 20)).toEqual(ayat);
    expect([...disk.keys()]).toEqual([path('p1_t20.json')]);
  });

  it('keeps prints and translations apart', async () => {
    await writePage(1, 20, ayat, 6);
    expect(await readPage(1, 20)).toBeNull();
    expect(await readPage(1, 131, 6)).toBeNull();
    expect(await readPage(1, 20, 6)).toEqual(ayat);
  });

  it('asks for a refresh from the fourth day and refuses the page from the sixth', async () => {
    await writePage(1, 20, ayat);
    age('p1_t20.json', 5);
    expect(pagesOlderThan(PAGE_REFRESH_MS, [1], 20)).toEqual([1]);
    expect(pagesOlderThan(PAGE_MAX_AGE_MS, [1], 20)).toEqual([]);
    expect(await readPage(1, 20)).toEqual(ayat);
    age('p1_t20.json', 6);
    expect(await readPage(1, 20)).toBeNull();
    expect(pagesOlderThan(PAGE_MAX_AGE_MS, [1], 20)).toEqual([1]);
    expect(disk.size).toBe(0);
  });

  it('treats a page of unknown age as too old', async () => {
    await writePage(1, 20, ayat);
    disk.get(path('p1_t20.json'))!.modified = 0;
    expect(await readPage(1, 20)).toBeNull();
  });

  it('does not trust a page dated in the future, but forgives a small clock change', async () => {
    await writePage(1, 20, ayat);
    age('p1_t20.json', -1);
    expect(await readPage(1, 20)).toBeNull();
    expect(pagesOlderThan(PAGE_MAX_AGE_MS, [1], 20)).toEqual([1]);
    await writePage(1, 20, ayat);
    age('p1_t20.json', -0.01);
    expect(await readPage(1, 20)).toEqual(ayat);
  });

  it('drops a damaged page so it is fetched again', async () => {
    await writePage(1, 20, ayat);
    disk.get(path('p1_t20.json'))!.content = '[{"verseKey":';
    expect(await readPage(1, 20)).toBeNull();
    expect(pagesOlderThan(PAGE_MAX_AGE_MS, [1], 20)).toEqual([1]);
  });

  it('ignores and clears what an app closed in the middle of a write left', async () => {
    disk.set(path('p2_t20.json.0.part'), { content: '[{', modified: Date.now() });
    expect(pagesOlderThan(PAGE_MAX_AGE_MS, [2], 20)).toEqual([2]);
    expect(disk.size).toBe(0);
  });

  it('says so when the phone is full, and keeps the old copy', async () => {
    await writePage(1, 20, ayat);
    phone.full = true;
    expect(await writePage(1, 20, [{ verseKey: '1:2' }])).toBe(false);
    expect(await readPage(1, 20)).toEqual(ayat);
  });

  it('removes other translations but not another print', async () => {
    await writePage(1, 20, ayat);
    await writePage(1, 131, ayat);
    await writePage(1, 131, ayat, 6);
    removeOtherTranslations(20);
    expect([...disk.keys()].sort()).toEqual([path('p1_t131_m6.json'), path('p1_t20.json')]);
  });
});
