import type { Reciter } from '../../../api/types';
import { isPerfectlyTimed, memorizeReciterFrom, perfectReciters } from '../memorizeReciter';

const r = (id: Reciter['id'], kind: Reciter['kind'], source: Reciter['source']): Reciter => ({
  id,
  name: String(id),
  style: null,
  kind,
  source,
});

describe('isPerfectlyTimed', () => {
  it('keeps only Quran.com recordings timed to every word', () => {
    expect(isPerfectlyTimed(r(7, 'ayah', 'qf'))).toBe(true); // Mishari al-Afasy
    expect(isPerfectlyTimed(r(159, 'chapter', 'qf'))).toBe(true); // Maher al-Muaiqly
  });

  it('drops machine-timed, ayah-timed and untimed recordings', () => {
    expect(isPerfectlyTimed(r(81, 'chapter', 'mp3quran'))).toBe(false);
    expect(isPerfectlyTimed(r(155, 'chapter', 'qf'))).toBe(false);
    expect(isPerfectlyTimed(r('ar.muhammadjibreel', 'ayah', 'alquranCloud'))).toBe(false);
    expect(isPerfectlyTimed(r(3, 'ayah', 'qf'))).toBe(false);
    expect(isPerfectlyTimed(r(1, 'ayah', 'qf'))).toBe(false);
  });

  it('filters a catalog down to them', () => {
    const list = [r(7, 'ayah', 'qf'), r(81, 'chapter', 'mp3quran'), r(13, 'chapter', 'qf')];
    expect(perfectReciters(list).map((x) => x.id)).toEqual([7, 13]);
  });
});

describe('memorizeReciterFrom', () => {
  it('keeps a saved perfectly timed pick', () => {
    expect(memorizeReciterFrom({ id: 13, kind: 'chapter', source: 'qf' })).toEqual({ id: 13, kind: 'chapter', source: 'qf' });
  });

  it('falls back to Mishari al-Afasy for anything else', () => {
    const afasy = { id: 7, kind: 'ayah', source: 'qf' };
    expect(memorizeReciterFrom(undefined)).toEqual(afasy);
    expect(memorizeReciterFrom({ id: 81, kind: 'chapter', source: 'mp3quran' })).toEqual(afasy);
    expect(memorizeReciterFrom({ id: 'x' })).toEqual(afasy);
  });
});
