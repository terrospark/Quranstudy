import { BAND_LINKS, streakBand } from '../streakBand';

const today = '2026-11-27';
const band = (current: number, completed: boolean, graceUsedOn: string | null = null, missed: string[] = []) =>
  streakBand({ current, completed, graceUsedOn, missed, today });
const ahead = (n: number) => Array<string>(n).fill('ahead');
const done = (n: number) => Array<string>(n).fill('done');

it('is a link for each day counted, then today still open, then the days ahead', () => {
  expect(band(12, false)).toEqual([...done(12), 'open', 'ahead']);
  expect(band(0, false)).toEqual(['open', ...ahead(13)]);
});

it('has no open link once today is completed', () => {
  expect(band(12, true)).toEqual([...done(12), ...ahead(2)]);
});

it('always has the same number of links, showing the latest days of a long streak', () => {
  for (const n of [0, 1, 13, 14, 15, 365]) for (const c of [true, false]) expect(band(n, c)).toHaveLength(BAND_LINKS);
  expect(band(365, false)).toEqual([...done(13), 'open']);
  expect(band(365, true)).toEqual(done(14));
});

it('puts the grace day on its own date, between the days it joined', () => {
  expect(band(3, false, '2026-11-25').slice(0, 5)).toEqual(['done', 'done', 'grace', 'done', 'open']);
  expect(band(3, true, '2026-11-25').slice(0, 4)).toEqual(['done', 'grace', 'done', 'done']);
  expect(band(3, false, '2026-11-26').slice(0, 5)).toEqual(['done', 'done', 'done', 'grace', 'open']);
});

it('shows an earlier grace day too, which only the history knows, each on its own date', () => {
  // Forgiven on the 24th and the 16th; the streak holds the 13 other days back to the 12th.
  expect(band(13, false, '2026-11-24', ['2026-11-16', '2026-11-24'])).toEqual([...done(2), 'grace', ...done(7), 'grace', ...done(2), 'open']);
});

it('never turns a counted day into a grace day because the history is behind', () => {
  expect(band(5, false, null, ['2026-11-26', '2026-11-25'])).toEqual([...done(5), 'open', ...ahead(8)]);
  expect(band(5, false, '2026-11-24', ['2026-11-26']).filter((x) => x === 'grace')).toHaveLength(1);
});

it('never shows two grace days closer than the server forgives them', () => {
  const missed = ['2026-11-23', '2026-11-22', '2026-11-20', '2026-11-16'];
  expect(band(13, false, '2026-11-24', missed)).toEqual([...done(2), 'grace', ...done(7), 'grace', ...done(2), 'open']);
});

it('draws nothing from before the streak began', () => {
  expect(band(2, true, null, ['2026-11-25'])).toEqual([...done(2), ...ahead(12)]);
});

it('drops a grace day that is older than the band', () => {
  expect(band(60, false, '2026-10-20')).not.toContain('grace');
});
