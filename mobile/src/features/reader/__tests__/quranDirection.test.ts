import fs from 'fs';
import path from 'path';

const READER = path.join(__dirname, '..');

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sources(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

/**
 * `row-reverse` is how the reader lays Quran words out right to left. In a right-to-left
 * interface React Native turns it round, so each such style must pin its direction.
 */
it('every reader style that uses row-reverse pins the layout direction', () => {
  const unpinned: string[] = [];
  let seen = 0;
  for (const file of sources(READER)) {
    const src = fs.readFileSync(file, 'utf8');
    for (const match of src.matchAll(/flexDirection: 'row-reverse'/g)) {
      seen += 1;
      const open = src.lastIndexOf('{', match.index);
      if (!src.slice(open, match.index).includes('...quranLtr')) {
        unpinned.push(`${path.relative(READER, file)}:${src.slice(0, match.index).split('\n').length}`);
      }
    }
  }
  expect(seen).toBeGreaterThanOrEqual(9);
  expect(unpinned).toEqual([]);
});

it('the printed page and the surah banner keep their sides', () => {
  expect(fs.readFileSync(path.join(READER, 'MushafPager.tsx'), 'utf8')).toMatch(/\n  page: \{ \.\.\.quranLtr,/);
  expect(fs.readFileSync(path.join(READER, 'SurahBanner.tsx'), 'utf8')).toMatch(/\n  outer: \{[^}]*\.\.\.quranLtr,/);
});
