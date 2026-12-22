import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import { answeredIds, answerPicture, coverPicture } from '../content/pictures';
import { lessonPages } from '../pages';
import { PICTURE_NAMES } from '../pictures';
import { ROUTE } from '../route';

const FOLDER = join(__dirname, '../../../../assets/pictures');
const VILLAGE = join(__dirname, '../../../../../tools/pictures/village.py');

describe('the lesson pictures', () => {
  const files = readdirSync(FOLDER);

  it('has one file for every name, and none left over', () => {
    expect([...files].sort()).toEqual(PICTURE_NAMES.map((n) => `${n}.webp`).sort());
  });

  it('can draw every one of them again', () => {
    const village = readFileSync(VILLAGE, 'utf8');
    expect(PICTURE_NAMES.filter((n) => !new RegExp(`\\b${n}\\b`).test(village))).toEqual([]);
  });

  it('stays light: under 40 KB each and 1.2 MB together', () => {
    const sizes = files.map((f) => statSync(join(FOLDER, f)).size);
    expect(Math.max(...sizes)).toBeLessThan(40_000);
    expect(sizes.reduce((a, b) => a + b, 0)).toBeLessThan(1_200_000);
  });

  it('gives every step a picture of its own to be known by', () => {
    expect(ROUTE.filter((w) => !coverPicture(w.id)).map((w) => w.id)).toEqual([]);
    expect(ROUTE.map((w) => coverPicture(w.id)!.name).filter((n) => !PICTURE_NAMES.includes(n))).toEqual([]);
  });

  it('keeps answer pictures only for questions the lessons still ask with a sentence', () => {
    const asked = new Set(ROUTE.flatMap((w) => lessonPages(w.id).flatMap((p) => (p.kind === 'drill' && p.drill.ar ? [p.drill.id] : []))));
    expect(answeredIds().filter((id) => !asked.has(id))).toEqual([]);
    expect(answeredIds().map((id) => answerPicture(id, undefined)!.name).filter((n) => !PICTURE_NAMES.includes(n))).toEqual([]);
  });
});
