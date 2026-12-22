import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import { PICTURE_NAMES } from '../pictures';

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
});
