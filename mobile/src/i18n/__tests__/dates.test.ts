import { readableDate } from '../dates';

describe('readableDate', () => {
  it('writes a stored day the way a person would', () => {
    expect(readableDate('2026-11-18', 'en')).toBe('Nov 18, 2026');
  });
  it('accepts a full timestamp and keeps its calendar day', () => {
    expect(readableDate('2026-11-18T23:30:00.000Z', 'en')).toBe('Nov 18, 2026');
  });
  it('keeps Western digits in Arabic', () => {
    expect(readableDate('2026-11-18', 'ar')).toMatch(/18/);
  });
  it('returns the input when it is not a date', () => {
    expect(readableDate('soon', 'en')).toBe('soon');
  });
});
