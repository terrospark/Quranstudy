import { describe, expect, it } from 'vitest';
import { normaliseSegments, versesToAudioFiles } from '../../src/content/recitationTimings.js';

describe('normaliseSegments', () => {
  it('reads 4-tuples as [index, position, start, end]', () => {
    expect(
      normaliseSegments([
        [0, 1, 80, 960],
        [1, 2, 970, 1800],
      ]),
    ).toEqual([
      [1, 80, 960],
      [2, 970, 1800],
    ]);
  });

  it('reads 3-tuples as [position, start, end] and sorts by position', () => {
    expect(
      normaliseSegments([
        [2, 580, 1409],
        [1, 0, 580],
      ]),
    ).toEqual([
      [1, 0, 580],
      [2, 580, 1409],
    ]);
  });

  it('sorts by start time even when position order differs', () => {
    expect(
      normaliseSegments([
        [1, 900, 1200],
        [2, 100, 400],
      ]),
    ).toEqual([
      [2, 100, 400],
      [1, 900, 1200],
    ]);
  });

  it('drops fractional entries', () => {
    expect(
      normaliseSegments([
        [1, 0.5, 900],
        [1.5, 0, 9],
        [1, 0, 9.2],
      ]),
    ).toEqual([]);
  });

  it('drops malformed segments', () => {
    expect(
      normaliseSegments([
        [0, 0, 10],
        [1, 500, 400],
        [1, -5, 10],
        ['a', 1, 2],
        [1, 2],
      ]),
    ).toEqual([]);
  });

  it.each([undefined, null, 'x'])('returns [] for %s', (v) => {
    expect(normaliseSegments(v)).toEqual([]);
  });
});

describe('versesToAudioFiles', () => {
  it('maps verses with audio and passes pagination through', () => {
    const out = versesToAudioFiles({
      verses: [
        {
          verse_key: '1:1',
          audio: { url: 'https://verses.quran.com/a.mp3', segments: [[0, 1, 0, 500]] },
        },
        { verse_key: '1:2' },
      ],
      pagination: { next_page: null },
    });
    expect(out.audio_files).toEqual([
      { verse_key: '1:1', url: 'https://verses.quran.com/a.mp3', segments: [[1, 0, 500]] },
    ]);
    expect(out.pagination).toEqual({ next_page: null });
  });

  it('maps a missing segments field to []', () => {
    const out = versesToAudioFiles({
      verses: [{ verse_key: '1:1', audio: { url: 'https://x/a.mp3' } }],
    });
    expect(out.audio_files[0]!.segments).toEqual([]);
  });
});
