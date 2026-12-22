import { markDone, type FatihahJourney, type JourneyAyah } from '../teacher';

jest.mock('../client', () => ({ api: jest.fn() }));
jest.mock('../queries', () => ({ LIVE_STALE_MS: 0 }));
jest.mock('../../sync/queue', () => ({ createRequestId: jest.fn(), writeOrQueue: jest.fn() }));

const ayahs = (chapter: number, total: number, done: number, open = true): JourneyAyah[] =>
  Array.from({ length: total }, (_, i) => ({
    verseKey: `${chapter}:${i + 1}`,
    state: i < done ? 'done' : i === done && open ? 'current' : 'later',
    completedAt: i < done ? '2026-12-01T00:00:00Z' : null,
  }));

const journey = (fatihahDone: number, ikhlasDone = 0): FatihahJourney => {
  const open = fatihahDone === 7;
  return {
    chapter: 1,
    ayahs: ayahs(1, 7, fatihahDone),
    current: open ? null : `1:${fatihahDone + 1}`,
    surahs: [
      { chapter: 112, open, ayahs: ayahs(112, 4, ikhlasDone, open), current: open ? `112:${ikhlasDone + 1}` : null },
      { chapter: 108, open, ayahs: ayahs(108, 3, 0, open), current: open ? '108:1' : null },
    ],
  };
};

describe('markDone', () => {
  it('moves Al-Fātiḥah on by one ayah and leaves the surahs closed', () => {
    const j = markDone(journey(2), '1:3');
    expect(j.current).toBe('1:4');
    expect(j.ayahs[2]!.state).toBe('done');
    expect(j.surahs).toEqual(journey(2).surahs);
  });

  it('opens every surah at its first ayah with the last ayah of Al-Fātiḥah', () => {
    const j = markDone(journey(6), '1:7');
    expect(j.current).toBeNull();
    expect(j.surahs!.map((s) => [s.open, s.current, s.ayahs[0]!.state])).toEqual([
      [true, '112:1', 'current'],
      [true, '108:1', 'current'],
    ]);
  });

  it('moves only the surah the ayah belongs to, and ends it with its last ayah', () => {
    const j = markDone(journey(7, 1), '112:2');
    expect(j.surahs!.map((s) => s.current)).toEqual(['112:3', '108:1']);
    expect(j.current).toBeNull();
    expect(markDone(journey(7, 3), '112:4').surahs![0]!.current).toBeNull();
  });

  it('still works for a journey kept on the phone from before the prayer surahs', () => {
    const { surahs: _gone, ...old } = journey(6);
    const j = markDone(old, '1:7');
    expect(j.current).toBeNull();
    expect('surahs' in j).toBe(false);
  });
});
