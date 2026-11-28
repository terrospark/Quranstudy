import { isPopularReciter, POPULAR_MP3QURAN, reciterTiming } from '../popularReciters';

describe('isPopularReciter', () => {
  it('keeps every Quran.com ayah reciter', () => {
    expect(isPopularReciter(7, 'ayah', 'qf')).toBe(true);
    expect(isPopularReciter(11, 'ayah', 'qf')).toBe(true);
  });

  it('keeps only the listed full-surah and other-source reciters', () => {
    expect(isPopularReciter(174, 'chapter', 'qf')).toBe(true);
    expect(isPopularReciter(161, 'chapter', 'qf')).toBe(false);
    expect(isPopularReciter('ar.mahermuaiqly', 'ayah', 'alquranCloud')).toBe(true);
    expect(isPopularReciter('ar.parhizgar', 'ayah', 'alquranCloud')).toBe(false);
    expect(isPopularReciter(30, 'chapter', 'mp3quran')).toBe(true);
    expect(isPopularReciter(999, 'chapter', 'mp3quran')).toBe(false);
  });

  it('lists no mp3quran.net reciter that Quran.com or AlQuranCloud already offers', () => {
    // mp3quran ids of Afasy, Sudais, Shuraim, Husary, Minshawi, AbdulBasit, Shatri, Rifai, Tablawi,
    // Yasser, Ajmy, Basfar, Huthaifi, Ayyub and Maher.
    for (const dup of [123, 54, 31, 118, 119, 112, 51, 53, 4, 89, 106, 92, 5, 60, 74, 109, 133]) {
      expect(POPULAR_MP3QURAN.has(dup)).toBe(false);
    }
  });
});

describe('reciterTiming', () => {
  it('sorts reciters by how closely their audio follows the text', () => {
    expect(reciterTiming(7, 'ayah', 'qf')).toBe('word');
    expect(reciterTiming(174, 'chapter', 'qf')).toBe('word');
    expect(reciterTiming(172, 'chapter', 'qf')).toBe('word');
    expect(reciterTiming('ar.mahermuaiqly', 'ayah', 'alquranCloud')).toBe('ayah');
    expect(reciterTiming(30, 'chapter', 'mp3quran')).toBe('ayah');
    expect(reciterTiming(155, 'chapter', 'qf')).toBe('ayah');
    expect(reciterTiming(160, 'chapter', 'qf')).toBe('none');
  });
});
