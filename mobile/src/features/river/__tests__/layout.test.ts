import type { DailyPortionState } from "../../../api/types";
import { streamFill } from "../fill";
import { riverLayout } from "../layout";

describe("riverLayout", () => {
  const cases = [320, 350, 430].flatMap((w) =>
    [1, 2, 3, 4, 5, 6].map((n) => [n, w] as const),
  );
  it.each(cases)(
    "lays out %i streams at width %i, aligned, in bounds, no overlap",
    (n, width) => {
      const l = riverLayout(n, width);
      expect(l.streams).toHaveLength(n);
      expect(l.overflow).toBe(0);
      l.streams.forEach((s, i) => {
        expect(s.d.endsWith(`${l.merge.x} ${l.merge.y}`)).toBe(true);
        const startX = Number(s.d.split(" ")[1]);
        expect(startX).toBeCloseTo((width * (i + 0.5)) / n, 0);
        expect(Math.abs(s.labelX - startX)).toBeLessThanOrEqual(30);
        expect(s.labelX - 55).toBeGreaterThanOrEqual(0);
        expect(s.labelX + 55).toBeLessThanOrEqual(width);
        expect(s.labelY + 22).toBeLessThanOrEqual(l.merge.y);
      });
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const a = l.streams[i];
          const b = l.streams[j];
          const apart =
            Math.abs(a.labelX - b.labelX) >= 110 ||
            Math.abs(a.labelY - b.labelY) >= 44;
          expect(apart).toBe(true);
        }
      }
    },
  );

  it("groups learners past six", () => {
    const l = riverLayout(8, 350);
    expect(l.streams).toHaveLength(5);
    expect(l.overflow).toBe(3);
  });

  it("has a fixed merge point and a river cubic", () => {
    const l = riverLayout(3, 350);
    expect(l.merge).toEqual({ x: 175, y: 250 });
    expect(l.river.startsWith("M 175 250 C")).toBe(true);
    expect(l.river.endsWith(" 122.5 300")).toBe(true);
  });
});

const state = (over: Partial<DailyPortionState>): DailyPortionState => ({
  settings: { unit: "ayahs", amount: 10, reminderTime: null, ways: "read" as const, memorizeUnit: null, memorizeAmount: null, memorizeStartPosition: null, timezone: "UTC", includeAdhkar: false },
  today: { date: "2026-11-09", amountDone: 0, completed: false, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false },
  streak: { current: 0, longest: 0, graceAvailable: false, graceUsedOn: null },
  portion: null,
  memorize: null,
  portionError: null,
  ...over,
});

describe("streamFill", () => {
  it("fills by portion, by amount, and caps at one", () => {
    const portion = {
      from: "1:1",
      to: "1:10",
      keys: [],
      total: 10,
      done: ["1:1", "1:2", "1:3", "1:4"],
      remaining: 6,
    };
    expect(streamFill(state({ portion }))).toEqual({
      fraction: 0.4,
      done: 4,
      goal: 10,
      unit: "ayahs",
    });
    const mins = state({
      settings: {
        unit: "minutes",
        amount: 20,
        reminderTime: null, ways: "read" as const, memorizeUnit: null, memorizeAmount: null, memorizeStartPosition: null,
        timezone: "UTC", includeAdhkar: false,
      },
      today: { date: "2026-11-09", amountDone: 30, completed: false, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false },
    });
    expect(streamFill(mins)?.fraction).toBe(1);
    expect(streamFill(state({ settings: null }))).toBeNull();
    expect(streamFill(undefined)).toBeNull();
  });

  it("handles zero amount, zero-total portion, and non-ayah units with a portion", () => {
    const zero = {
      settings: {
        unit: "pages" as const,
        amount: 0,
        reminderTime: null, ways: "read" as const, memorizeUnit: null, memorizeAmount: null, memorizeStartPosition: null,
        timezone: "UTC", includeAdhkar: false,
      },
    };
    expect(streamFill(state(zero))?.fraction).toBe(0);
    const p = (total: number) => ({
      from: "a",
      to: "b",
      keys: [],
      total,
      done: ["1:1"],
      remaining: 0,
    });
    const today = { date: "x", amountDone: 3, completed: false, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false };
    expect(streamFill(state({ portion: p(0), today }))).toMatchObject({
      done: 3,
      goal: 10,
    });
    const mins = {
      unit: "minutes" as const,
      amount: 20,
      reminderTime: null, ways: "read" as const, memorizeUnit: null, memorizeAmount: null, memorizeStartPosition: null,
      timezone: "UTC", includeAdhkar: false,
    };
    expect(
      streamFill(state({ settings: mins, portion: p(10), today })),
    ).toMatchObject({ done: 3, goal: 20 });
    const done = { date: "x", amountDone: 3, completed: true, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false };
    expect(streamFill(state({ today: done }))).toMatchObject({
      fraction: 1,
      done: 3,
      goal: 10,
    });
  });

  it("is full when completed", () => {
    expect(
      streamFill(
        state({ today: { date: "x", amountDone: 0, completed: true, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false } }),
      )?.fraction,
    ).toBe(1);
  });
});
