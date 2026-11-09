import type { WirdState } from '../../../api/types';
import { streamFill } from '../fill';
import { riverLayout } from '../layout';

describe('riverLayout', () => {
  it.each([1, 2, 3, 4, 5, 6])('lays out %i streams that all end at the merge point', (n) => {
    const width = 350;
    const l = riverLayout(n, width);
    expect(l.streams).toHaveLength(n);
    expect(l.overflow).toBe(0);
    for (const s of l.streams) {
      expect(s.d.endsWith(`${l.merge.x} ${l.merge.y}`)).toBe(true);
      expect(s.labelX - 55).toBeGreaterThanOrEqual(0);
      expect(s.labelX + 55).toBeLessThanOrEqual(width);
    }
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = l.streams[i];
        const b = l.streams[j];
        const apart = Math.abs(a.labelX - b.labelX) >= 110 || Math.abs(a.labelY - b.labelY) >= 44;
        expect(apart).toBe(true);
      }
    }
  });

  it('groups learners past six', () => {
    const l = riverLayout(8, 350);
    expect(l.streams).toHaveLength(5);
    expect(l.overflow).toBe(3);
  });

  it('has a fixed merge point and a river cubic', () => {
    const l = riverLayout(3, 400);
    expect(l.merge).toEqual({ x: 200, y: 250 });
    expect(l.river.startsWith('M 200 250 C')).toBe(true);
    expect(l.river.endsWith(`${400 * 0.35} 300`)).toBe(true);
  });
});

const state = (over: Partial<WirdState>): WirdState => ({
  settings: { unit: 'ayahs', amount: 10, reminderTime: null, timezone: 'UTC' },
  today: { date: '2026-11-09', amountDone: 0, completed: false },
  streak: { current: 0, longest: 0, graceAvailable: false, graceUsedOn: null },
  portion: null,
  portionError: null,
  ...over,
});

describe('streamFill', () => {
  it('fills by portion, by amount, and caps at one', () => {
    const portion = {
      from: '1:1',
      to: '1:10',
      keys: [],
      total: 10,
      done: ['1:1', '1:2', '1:3', '1:4'],
      remaining: 6,
    };
    expect(streamFill(state({ portion }))).toEqual({
      fraction: 0.4,
      done: 4,
      goal: 10,
      unit: 'ayahs',
    });
    const mins = state({
      settings: { unit: 'minutes', amount: 20, reminderTime: null, timezone: 'UTC' },
      today: { date: '2026-11-09', amountDone: 30, completed: false },
    });
    expect(streamFill(mins)?.fraction).toBe(1);
    expect(streamFill(state({ settings: null }))).toBeNull();
    expect(streamFill(undefined)).toBeNull();
  });

  it('is full when completed', () => {
    expect(streamFill(state({ today: { date: 'x', amountDone: 0, completed: true } }))?.fraction).toBe(1);
  });
});
