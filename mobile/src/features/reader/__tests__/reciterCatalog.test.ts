import type { Reciter } from '../../../api/types';
import { currentReciter, foldForSearch, groupReciters, reciterDetail } from '../reciterCatalog';

const r = (id: Reciter['id'], name: string, source: Reciter['source'], kind: Reciter['kind'] = 'ayah', style: string | null = null): Reciter => ({
  id, name, source, kind, style,
});
const all = [
  r(5, 'Ahmad Al-Ajmy', 'mp3quran', 'chapter', 'Murattal'),
  r(7, 'Mishari Rashid al-Afasy', 'qf'),
  r('ar.abdullahbasfar', 'Abdullah Basfar', 'alquranCloud'),
  r(97, 'Yasser ad-Dussary', 'qf', 'chapter', 'Murattal'),
  r(12, 'سعود الشُّرَيم', 'mp3quran', 'chapter'),
];
const labels = { alQuranCloud: 'AlQuran Cloud', mp3Quran: 'mp3quran.net', fullSurah: 'Full surah' };

describe('foldForSearch', () => {
  it('drops case, accents, Arabic vowels, hamza seats and apostrophes', () => {
    expect(foldForSearch('Al-Ḥuṣarī')).toBe('alhusari');
    expect(foldForSearch('الشُّرَيم')).toBe('الشريم');
    expect(foldForSearch('أحمد')).toBe('احمد');
  });
});

describe('groupReciters', () => {
  it('groups every reciter by source in a fixed order when there is no query', () => {
    const groups = groupReciters(all, '');
    expect(groups.map((g) => [g.source, g.reciters.length])).toEqual([['qf', 2], ['alquranCloud', 1], ['mp3quran', 2]]);
  });

  it('matches every word of the query in the name or style, ignoring vowels', () => {
    expect(groupReciters(all, 'murattal').flatMap((g) => g.reciters.map((x) => x.id))).toEqual([97, 5]);
    expect(groupReciters(all, 'rashid afasy').flatMap((g) => g.reciters.map((x) => x.id))).toEqual([7]);
    expect(groupReciters(all, 'الشريم').flatMap((g) => g.reciters.map((x) => x.id))).toEqual([12]);
  });

  it('drops groups with no match, and returns nothing for a query no one matches', () => {
    expect(groupReciters(all, 'basfar').map((g) => g.source)).toEqual(['alquranCloud']);
    expect(groupReciters(all, 'zzz')).toEqual([]);
  });
});

describe('currentReciter', () => {
  it('needs id, kind and source to agree, since ids repeat across sources', () => {
    expect(currentReciter(all, 5, 'chapter', 'mp3quran')?.name).toBe('Ahmad Al-Ajmy');
    expect(currentReciter(all, 5, 'chapter', 'qf')).toBeNull();
  });
});

describe('reciterDetail', () => {
  it('names the style and where whole-surah or outside audio comes from', () => {
    expect(reciterDetail(all[0], labels)).toBe('Murattal · mp3quran.net');
    expect(reciterDetail(all[2], labels)).toBe('AlQuran Cloud');
    expect(reciterDetail(all[3], labels)).toBe('Murattal · Full surah');
    expect(reciterDetail(all[1], labels)).toBeNull();
  });
});
