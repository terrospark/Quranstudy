import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AYAH_OF, NO_AYAH, ayahOf } from '../ayahOf';
import { lessonPages } from '../pages';
import { ROUTE } from '../route';

describe('the ayah a rung ends in', () => {
  it('covers every rung, or says that the rung has none', () => {
    const ids = ROUTE.map((w) => w.id);
    expect([...Object.keys(AYAH_OF), ...NO_AYAH].sort()).toEqual([...ids].sort());
    expect(NO_AYAH.filter((id) => ayahOf(id))).toEqual([]);
  });

  it('holds references only: no Arabic letter is ever typed in the file', () => {
    expect(readFileSync(join(__dirname, '..', 'ayahOf.ts'), 'utf8')).not.toMatch(/[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/);
  });

  it('points at real places: a surah and ayah number, and word positions counted once', () => {
    for (const [id, a] of Object.entries(AYAH_OF)) {
      const [surah, ayah] = a.verseKey.split(':').map(Number);
      expect([id, surah >= 1 && surah <= 114, ayah >= 1 && ayah <= 286]).toEqual([id, true, true]);
      expect(a.words.length).toBeGreaterThan(0);
      expect(new Set(a.words).size).toBe(a.words.length);
      expect(a.words.every((w) => Number.isInteger(w) && w >= 1)).toBe(true);
      expect(a.find.trim()).toBe(a.find);
      expect(a.find.endsWith('.')).toBe(false);
    }
  });

  it('comes last before the closing page', () => {
    for (const w of ROUTE) {
      const kinds = lessonPages(w.id).map((p) => p.kind);
      expect([w.id, kinds.indexOf('ayah')]).toEqual([w.id, ayahOf(w.id) ? kinds.length - 2 : -1]);
    }
  });
});
