import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import quranMeta from '../../../api/quranMeta.json';
import { carBrowse, placeFromReaderPath, type CarChapter } from '../browse';

const chapters: CarChapter[] = quranMeta.chapters.map((c) => ({ id: c.id, name: c.name_simple, ayahCount: c.verses_count }));

describe('placeFromReaderPath', () => {
  it('reads the paths the reader saves', () => {
    expect(placeFromReaderPath('/reader/2?verse=255', chapters)).toEqual({ id: '2:255', chapter: 2, verseKey: '2:255' });
    expect(placeFromReaderPath('/reader/36', chapters)).toEqual({ id: '36', chapter: 36, verseKey: null });
  });

  it.each([null, '', '/reader/0', '/reader/115', '/reader/1?verse=8', '/reader/1?verse=0', '/adhkar/27', '/reader/2/x'])(
    'offers nothing for %s', (path) => expect(placeFromReaderPath(path, chapters)).toBeNull(),
  );
});

describe('carBrowse', () => {
  it('lists every surah when the car has room', () => {
    const { resume, surahs } = carBrowse(null, chapters, 200);
    expect(resume).toBeNull();
    expect('rows' in surahs && surahs.rows.map((r) => r.chapter)).toEqual(chapters.map((c) => c.id));
  });

  it.each([12, 24, 100])('loses no surah and never passes %i rows a list', (max) => {
    const { surahs } = carBrowse('/reader/2?verse=255', chapters, max);
    if (!('groups' in surahs)) throw new Error('expected groups');
    expect(surahs.groups.length).toBeLessThanOrEqual(max);
    for (const g of surahs.groups) expect(g.rows.length).toBeLessThanOrEqual(max);
    expect(surahs.groups.flatMap((g) => g.rows.map((r) => r.chapter))).toEqual(chapters.map((c) => c.id));
  });

  it('puts the place to go on with first, by name and reference only', () => {
    expect(carBrowse('/reader/2?verse=255', chapters, 12).resume?.title).toBe('Al-Baqarah 2:255');
  });
});

// Apple rejects a build that claims an entitlement it has not granted.
test('nothing claims CarPlay before Apple grants it', () => {
  expect(readFileSync(join(__dirname, '../../../../app.json'), 'utf8')).not.toMatch(/carplay|CPTemplate/i);
});
