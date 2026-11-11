import { formatCompact, formatDuration, formatPercent } from '../format';

describe('formatCompact', () => {
  it('keeps small numbers, shortens thousands and millions', () => {
    expect(formatCompact(0)).toBe('0');
    expect(formatCompact(950)).toBe('950');
    expect(formatCompact(894_700)).toBe('894.7k');
    expect(formatCompact(12_000)).toBe('12k');
    expect(formatCompact(1_250_000)).toBe('1.3m');
  });
});

describe('formatDuration', () => {
  it('shows hours and minutes', () => {
    expect(formatDuration(16 * 3600 + 30 * 60)).toBe('16h 30m');
    expect(formatDuration(45 * 60 + 59)).toBe('45m');
    expect(formatDuration(59)).toBe('0m');
    expect(formatDuration(3600)).toBe('1h 0m');
  });
});

describe('formatPercent', () => {
  it('rounds and survives an empty total', () => {
    expect(formatPercent(748, 6236)).toBe('12%');
    expect(formatPercent(0, 6236)).toBe('0%');
    expect(formatPercent(6236, 6236)).toBe('100%');
    expect(formatPercent(1, 0)).toBe('0%');
  });
});
