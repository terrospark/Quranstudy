import type { Reciter } from '../../../api/types';
import { currentReciter, foldForSearch, groupPeople, styleLabel } from '../reciterCatalog';

const r = (id: Reciter['id'], name: string, source: Reciter['source'], kind: Reciter['kind'] = 'ayah', style: string | null = null): Reciter => ({
  id, name, source, kind, style,
});
const all = [
  r(5, 'Ahmad Al-Ajmy', 'mp3quran', 'chapter', 'Murattal'),
  r(7, 'Mishari Rashid al-Afasy', 'qf'),
  r('ar.abdullahbasfar', 'Abdullah Basfar', 'alquranCloud'),
  r(9, 'Mohamed Siddiq al-Minshawi', 'qf', 'ayah', 'Murattal'),
  r(8, 'Mohamed Siddiq al-Minshawi', 'qf', 'ayah', 'Mujawwad'),
  r(77, 'سعود الشُّرَيم', 'mp3quran', 'chapter'),
];

describe('foldForSearch', () => {
  it('drops case, accents, Arabic vowels, hamza seats and apostrophes', () => {
    expect(foldForSearch('Al-Ḥuṣarī')).toBe('alhusari');
    expect(foldForSearch('الشُّرَيم')).toBe('الشريم');
    expect(foldForSearch('أحمد')).toBe('احمد');
  });
});

describe('groupPeople', () => {
  it('lists each person once, in alphabetical order, with all their recordings', () => {
    const people = groupPeople(all, '');
    expect(people.map((p) => [p.name, p.recordings.length])).toEqual([
      ['Abdullah Basfar', 1],
      ['Ahmad Al-Ajmy', 1],
      ['Mishari Rashid al-Afasy', 1],
      ['Mohamed Siddiq al-Minshawi', 2],
      ['سعود الشُّرَيم', 1],
    ]);
  });

  it('carries the Arabic name of a known reciter', () => {
    expect(groupPeople(all, 'minshawi')[0].arabic).toBe('محمد صديق المنشاوي');
  });

  it('matches every word of the query in the name, the Arabic name or the style, ignoring vowels', () => {
    expect(groupPeople(all, 'mujawwad').map((p) => p.name)).toEqual(['Mohamed Siddiq al-Minshawi']);
    expect(groupPeople(all, 'rashid afasy').map((p) => p.name)).toEqual(['Mishari Rashid al-Afasy']);
    expect(groupPeople(all, 'الشريم').map((p) => p.name)).toEqual(['سعود الشُّرَيم']);
    expect(groupPeople(all, 'العفاسي').map((p) => p.name)).toEqual(['Mishari Rashid al-Afasy']);
    expect(groupPeople(all, 'zzz')).toEqual([]);
  });
});

describe('currentReciter', () => {
  it('needs id, kind and source to agree, since ids repeat across sources', () => {
    expect(currentReciter(all, 5, 'chapter', 'mp3quran')?.name).toBe('Ahmad Al-Ajmy');
    expect(currentReciter(all, 5, 'chapter', 'qf')).toBeNull();
  });
});

describe('styleLabel', () => {
  it('names murattal, mujawwad and teaching recordings plainly, and keeps any other style', () => {
    expect(styleLabel('Almusshaf Al Mojawwad')).toBe('Mujawwad');
    expect(styleLabel('Murattal')).toBe('Murattal');
    expect(styleLabel('Muallim')).toBe('Muallim');
    expect(styleLabel(' Streaming ')).toBe('Streaming');
    expect(styleLabel(null)).toBeNull();
    expect(styleLabel('')).toBeNull();
  });
});
