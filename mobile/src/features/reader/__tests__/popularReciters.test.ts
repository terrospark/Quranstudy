import { currentReciterKey, isPopularReciter, POPULAR_MP3QURAN, reciterTiming } from '../popularReciters';

describe('isPopularReciter', () => {
  it('keeps every Quran.com ayah reciter', () => {
    expect(isPopularReciter(7, 'ayah', 'qf')).toBe(true);
    expect(isPopularReciter(11, 'ayah', 'qf')).toBe(true);
  });

  it('keeps only the listed full-surah and other-source reciters', () => {
    expect(isPopularReciter(174, 'chapter', 'qf')).toBe(true);
    expect(isPopularReciter(161, 'chapter', 'qf')).toBe(true);
    // Variants of reciters already offered: Minshawi with kids, Afasy streaming.
    expect(isPopularReciter(168, 'chapter', 'qf')).toBe(false);
    expect(isPopularReciter(173, 'chapter', 'qf')).toBe(false);
    expect(isPopularReciter('ar.muhammadjibreel', 'ayah', 'alquranCloud')).toBe(true);
    expect(isPopularReciter('ar.parhizgar', 'ayah', 'alquranCloud')).toBe(false);
    expect(isPopularReciter(81, 'chapter', 'mp3quran')).toBe(true);
    expect(isPopularReciter(999, 'chapter', 'mp3quran')).toBe(false);
  });

  it('lists no mp3quran.net reciter that Quran.com already offers', () => {
    // mp3quran ids of Afasy, Sudais, Shuraim, Husary, Minshawi, AbdulBasit, Shatri, Rifai, Tablawi,
    // Yasser, Ajmy, Maher, Ghamdi, Baleela and Ali Jaber.
    for (const dup of [123, 54, 31, 118, 119, 112, 51, 53, 4, 89, 106, 92, 5, 133, 30, 217, 76]) {
      expect(POPULAR_MP3QURAN.has(dup)).toBe(false);
    }
  });
});

describe('reciterTiming', () => {
  it('sorts reciters by how closely their audio follows the text', () => {
    expect(reciterTiming(7, 'ayah', 'qf')).toBe('word');
    expect(reciterTiming(174, 'chapter', 'qf')).toBe('word');
    expect(reciterTiming(172, 'chapter', 'qf')).toBe('word');
    expect(reciterTiming(160, 'chapter', 'qf')).toBe('word');
    expect(reciterTiming(81, 'chapter', 'mp3quran')).toBe('word');
    expect(reciterTiming('ar.muhammadjibreel', 'ayah', 'alquranCloud')).toBe('ayah');
    expect(reciterTiming(155, 'chapter', 'qf')).toBe('ayah');
    expect(reciterTiming(168, 'chapter', 'qf')).toBe('none');
  });

  it('gives every offered mp3quran.net reciter word timings', () => {
    for (const id of POPULAR_MP3QURAN.keys()) expect(reciterTiming(id, 'chapter', 'mp3quran')).toBe('word');
  });
});

describe('currentReciterKey', () => {
  it('carries a saved pick over to the recording with word timings', () => {
    expect(currentReciterKey({ id: 30, kind: 'chapter', source: 'mp3quran' })).toEqual({ id: 13, kind: 'chapter', source: 'qf' });
    expect(currentReciterKey({ id: 'ar.abdullahbasfar', kind: 'ayah', source: 'alquranCloud' })).toEqual({ id: 60, kind: 'chapter', source: 'mp3quran' });
    expect(currentReciterKey({ id: 97, kind: 'chapter', source: 'qf' })).toEqual({ id: 174, kind: 'chapter', source: 'qf' });
  });

  it('points every moved reciter at one that is offered with word timings', () => {
    for (const old of [
      { id: 30, kind: 'chapter', source: 'mp3quran' }, { id: 217, kind: 'chapter', source: 'mp3quran' }, { id: 76, kind: 'chapter', source: 'mp3quran' },
      { id: 'ar.ahmedajamy', kind: 'ayah', source: 'alquranCloud' }, { id: 'ar.mahermuaiqly', kind: 'ayah', source: 'alquranCloud' },
      { id: 'ar.abdullahbasfar', kind: 'ayah', source: 'alquranCloud' }, { id: 'ar.hudhaify', kind: 'ayah', source: 'alquranCloud' },
      { id: 'ar.muhammadayyoub', kind: 'ayah', source: 'alquranCloud' },
    ] as const) {
      const now = currentReciterKey(old);
      expect(isPopularReciter(now.id, now.kind, now.source)).toBe(true);
      expect(reciterTiming(now.id, now.kind, now.source)).toBe('word');
    }
  });

  it('leaves a reciter that has not moved alone', () => {
    expect(currentReciterKey({ id: 7, kind: 'ayah', source: 'qf' })).toEqual({ id: 7, kind: 'ayah', source: 'qf' });
  });
});
