import type { Chapter } from '../../../api/types';
import { portionTitle } from '../portionTitle';

const chapter = (id: number, nameSimple: string, versesCount: number): Chapter => ({
  id,
  nameSimple,
  nameArabic: '',
  translatedName: '',
  versesCount,
  revelationPlace: 'makkah',
  firstPage: 1,
  bismillahPre: true,
});
const chapters = [chapter(1, 'Al-Fatihah', 7), chapter(2, 'Al-Baqarah', 286)];

describe('portionTitle', () => {
  it('joins verses of one chapter with an en dash', () => {
    expect(portionTitle('1:1', '1:7', chapters)).toBe('Al-Fatihah 1–7');
  });

  it('names both chapters when the portion crosses into the next', () => {
    expect(portionTitle('1:1', '2:3', chapters)).toBe('Al-Fatihah 1 – Al-Baqarah 2:3');
  });

  it('falls back to the surah number while the names are loading', () => {
    expect(portionTitle('1:1', '1:7', [])).toBe('Surah 1 · 1–7');
  });

  it('shows a single ayah once', () => {
    expect(portionTitle('2:255', '2:255', chapters)).toBe('Al-Baqarah 255');
  });
});
