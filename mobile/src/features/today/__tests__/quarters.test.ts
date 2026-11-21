import type { WirdDay } from '../../../api/family';
import { calculateQuarters, TOTAL_QUARTERS } from '../quarters';

describe('calculateQuarters', () => {
  it('returns 0 done when there is no history or completion', () => {
    const q = calculateQuarters();
    expect(q.done).toBe(0);
    expect(q.total).toBe(TOTAL_QUARTERS);
    expect(q.markers).toEqual([false, false, false, false]);
    expect(q.label).toBe('This week: 0 of 4 quarters');
  });

  it('calculates done quarters from completed days', () => {
    const days: WirdDay[] = [
      { date: '2026-11-15', status: 'done' },
      { date: '2026-11-16', status: 'done' },
      { date: '2026-11-17', status: 'done' },
      { date: '2026-11-18', status: 'missed' },
    ];
    const q = calculateQuarters(days);
    expect(q.done).toBe(3);
    expect(q.markers).toEqual([true, true, true, false]);
    expect(q.label).toBe('This week: 3 of 4 quarters');
  });

  it('caps at total quarters when completed days exceed total', () => {
    const days: WirdDay[] = Array.from({ length: 6 }, (_, i) => ({
      date: `2026-11-${15 + i}`,
      status: 'done' as const,
    }));
    const q = calculateQuarters(days);
    expect(q.done).toBe(4);
    expect(q.markers).toEqual([true, true, true, true]);
    expect(q.label).toBe('This week: 4 of 4 quarters');
  });

  it('counts today if completed even if not yet in history', () => {
    const q = calculateQuarters([], true);
    expect(q.done).toBe(1);
    expect(q.markers).toEqual([true, false, false, false]);
  });
});
