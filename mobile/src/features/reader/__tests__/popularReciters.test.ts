import { currentReciterKey, isPopularReciter, POPULAR_MP3QURAN, reciterTiming } from '../popularReciters';

describe('isPopularReciter', () => {
  it('keeps the Quran.com ayah reciters that have word timings', () => {
    expect(isPopularReciter(7, 'ayah', 'qf')).toBe(true);
    expect(isPopularReciter(11, 'ayah', 'qf')).toBe(true);
    // AbdulBaset Mujawwad and Sudais lack word timings there; their mp3quran.net recordings are used.
    expect(isPopularReciter(1, 'ayah', 'qf')).toBe(false);
    expect(isPopularReciter(3, 'ayah', 'qf')).toBe(false);
    expect(isPopularReciter(51, 'chapter', 'mp3quran')).toBe(true);
    expect(isPopularReciter(54, 'chapter', 'mp3quran')).toBe(true);
  });

  it('keeps only the listed full-surah and other-source reciters', () => {
    expect(isPopularReciter(160, 'chapter', 'qf')).toBe(true);
    expect(isPopularReciter(172, 'chapter', 'qf')).toBe(true);
    // Their Quran.com timings run past the audio in places, so the mp3quran.net recordings are used.
    expect(isPopularReciter(174, 'chapter', 'qf')).toBe(false);
    expect(isPopularReciter(161, 'chapter', 'qf')).toBe(false);
    expect(isPopularReciter(19, 'chapter', 'qf')).toBe(false);
    // Variants of reciters already offered: Minshawi with kids, Afasy streaming.
    expect(isPopularReciter(168, 'chapter', 'qf')).toBe(false);
    expect(isPopularReciter(173, 'chapter', 'qf')).toBe(false);
    expect(isPopularReciter('ar.muhammadjibreel', 'ayah', 'alquranCloud')).toBe(true);
    expect(isPopularReciter('ar.parhizgar', 'ayah', 'alquranCloud')).toBe(false);
    expect(isPopularReciter(81, 'chapter', 'mp3quran')).toBe(true);
    expect(isPopularReciter(999, 'chapter', 'mp3quran')).toBe(false);
  });

  it('lists no mp3quran.net reciter that Quran.com already offers', () => {
    // mp3quran ids of Afasy, Shuraim, Husary, Minshawi, AbdulBasit Murattal, Shatri, Rifai, Tablawi,
    // Maher, Ghamdi and Baleela.
    for (const dup of [123, 31, 118, 119, 112, 53, 4, 89, 106, 133, 30, 217]) {
      expect(POPULAR_MP3QURAN.has(dup)).toBe(false);
    }
  });
});

describe('reciterTiming', () => {
  it('sorts reciters by how closely their audio follows the text', () => {
    expect(reciterTiming(7, 'ayah', 'qf')).toBe('word');
    expect(reciterTiming(92, 'chapter', 'mp3quran')).toBe('word');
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
    expect(currentReciterKey({ id: 97, kind: 'chapter', source: 'qf' })).toEqual({ id: 92, kind: 'chapter', source: 'mp3quran' });
    expect(currentReciterKey({ id: 3, kind: 'ayah', source: 'qf' })).toEqual({ id: 54, kind: 'chapter', source: 'mp3quran' });
  });

  it('points every moved reciter at one that is offered with word timings', () => {
    for (const old of [
      { id: 30, kind: 'chapter', source: 'mp3quran' }, { id: 217, kind: 'chapter', source: 'mp3quran' }, { id: 158, kind: 'chapter', source: 'qf' },
      { id: 'ar.ahmedajamy', kind: 'ayah', source: 'alquranCloud' }, { id: 'ar.mahermuaiqly', kind: 'ayah', source: 'alquranCloud' },
      { id: 'ar.abdullahbasfar', kind: 'ayah', source: 'alquranCloud' }, { id: 'ar.hudhaify', kind: 'ayah', source: 'alquranCloud' },
      { id: 'ar.muhammadayyoub', kind: 'ayah', source: 'alquranCloud' },
      { id: 97, kind: 'chapter', source: 'qf' }, { id: 174, kind: 'chapter', source: 'qf' }, { id: 161, kind: 'chapter', source: 'qf' },
      { id: 19, kind: 'chapter', source: 'qf' }, { id: 1, kind: 'ayah', source: 'qf' }, { id: 3, kind: 'ayah', source: 'qf' },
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
