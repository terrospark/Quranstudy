import { dateLine } from '../dateLine';

const friday = new Date(2026, 10, 27, 9, 0);

it('joins the weekday date and the Hijri date', () => {
  expect(dateLine(friday, '17 Jumada II 1448', 'en')).toBe('Friday 27 November, 17 Jumada II 1448');
});

it('gives the weekday date alone when there is no Hijri date', () => {
  expect(dateLine(friday, null, 'en')).toBe('Friday 27 November');
  expect(dateLine(friday, '  ', 'en')).toBe('Friday 27 November');
});

it('falls back to English for a locale the runtime does not know', () => {
  expect(dateLine(friday, null, 'not a locale')).toBe('Friday 27 November');
});
