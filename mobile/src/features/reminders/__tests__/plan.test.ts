import type { PrayerDay } from '../../prayer/schedule';
import { PRAYER_NAMES } from '../../prayer/times';
import { DEFAULT_REMINDERS, type LearnerReminders } from '../prefs';
import { fireAt, planReminders, PORTION_DAYS, type PlanInput } from '../plan';

const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m);

/** Seven days from 2026-12-04, Fajr 05:30 and Isha 19:00 local. */
const days: PrayerDay[] = Array.from({ length: 7 }, (_, i) => {
  const day = 4 + i;
  const times = {} as PrayerDay['times'];
  for (const p of PRAYER_NAMES) times[p] = at(day, 12);
  times.Fajr = at(day, 5, 30);
  times.Isha = at(day, 19, 0);
  return { date: `2026-12-${String(day).padStart(2, '0')}`, times };
});

const NOW = at(4, 7, 0);

const prefs = (over: Partial<LearnerReminders> = {}): LearnerReminders => ({ ...DEFAULT_REMINDERS, ...over });
const portionOn = (anchor = DEFAULT_REMINDERS.portion.anchor) => ({ enabled: true, anchor });
const reviewOn = (anchor = DEFAULT_REMINDERS.review.anchor) => ({ enabled: true, anchor });

const input = (over: Partial<PlanInput> = {}): PlanInput => ({
  now: NOW,
  prefs: prefs(),
  prayerDays: days,
  portionDoneToday: false,
  due: { today: null, tomorrow: null },
  hasPortion: true,
  ...over,
});

describe('fireAt', () => {
  it('adds the after-minutes to the prayer instant', () => {
    expect(fireAt({ kind: 'prayer', prayer: 'Fajr', after: 15 }, days[0])).toEqual(at(4, 5, 45));
  });

  it('uses device-local wall time for a time anchor', () => {
    for (const d of days) {
      const [y, m, day] = d.date.split('-').map(Number);
      expect(fireAt({ kind: 'time', time: '21:30' }, d)).toEqual(new Date(y, m - 1, day, 21, 30));
    }
  });
});

describe('planReminders: portion', () => {
  it('after Fajr plans 7 days, skipping today (passed), catching up from offset 2', () => {
    const plan = planReminders(input({ prefs: prefs({ portion: portionOn() }) }));
    expect(plan).toHaveLength(PORTION_DAYS - 1);
    expect(plan[0]).toEqual({ kind: 'portion', fireAt: at(5, 5, 45), catchUp: false });
    expect(plan.map((r) => r.kind === 'portion' && r.catchUp)).toEqual([false, true, true, true, true, true]);
  });

  it('plans today when the anchor is still ahead', () => {
    const plan = planReminders(
      input({ prefs: prefs({ portion: portionOn({ kind: 'prayer', prayer: 'Isha', after: 15 }) }) }),
    );
    expect(plan).toHaveLength(PORTION_DAYS);
    expect(plan[0]).toEqual({ kind: 'portion', fireAt: at(4, 19, 15), catchUp: false });
    expect(plan[1]).toMatchObject({ catchUp: false });
    expect(plan[2]).toMatchObject({ catchUp: true });
  });

  const isha = prefs({ portion: portionOn({ kind: 'prayer', prayer: 'Isha', after: 15 }) });

  it('skips today when the portion is done, keeps tomorrow', () => {
    const plan = planReminders(input({ prefs: isha, portionDoneToday: true }));
    expect(plan).toHaveLength(PORTION_DAYS - 1);
    expect(plan[0].fireAt).toEqual(at(5, 19, 15));
  });

  it('skips today while the portion state is unknown', () => {
    const plan = planReminders(input({ prefs: isha, portionDoneToday: null }));
    expect(plan[0].fireAt).toEqual(at(5, 19, 15));
  });

  it('plans nothing without a Daily Portion', () => {
    expect(planReminders(input({ prefs: isha, hasPortion: false }))).toEqual([]);
  });
});

describe('planReminders: review', () => {
  const on = prefs({ review: reviewOn({ kind: 'time', time: '20:00' }) });

  it('plans one reminder for the day that has due items', () => {
    const plan = planReminders(
      input({ prefs: on, due: { today: { total: 12, hifz: 3 }, tomorrow: { total: 0, hifz: 0 } } }),
    );
    expect(plan).toEqual([{ kind: 'review', fireAt: at(4, 20, 0), due: 12, hifzFirst: true }]);
  });

  it('plans nothing for a day whose count is unknown', () => {
    const plan = planReminders(input({ prefs: on, due: { today: null, tomorrow: { total: 4, hifz: 0 } } }));
    expect(plan).toEqual([{ kind: 'review', fireAt: at(5, 20, 0), due: 4, hifzFirst: false }]);
  });

  it('skips a review time that has already passed', () => {
    const late = prefs({ review: reviewOn({ kind: 'time', time: '06:00' }) });
    expect(planReminders(input({ prefs: late, due: { today: { total: 5, hifz: 1 }, tomorrow: null } }))).toEqual([]);
  });
});

describe('planReminders: general', () => {
  it('returns [] when both kinds are off', () => {
    expect(planReminders(input({ due: { today: { total: 9, hifz: 9 }, tomorrow: { total: 9, hifz: 9 } } }))).toEqual([]);
  });

  it('sorts by fireAt', () => {
    const both = prefs({
      portion: portionOn({ kind: 'time', time: '21:00' }),
      review: reviewOn({ kind: 'time', time: '08:00' }),
    });
    const plan = planReminders(
      input({ prefs: both, due: { today: { total: 2, hifz: 0 }, tomorrow: { total: 2, hifz: 0 } } }),
    );
    const times = plan.map((r) => r.fireAt.getTime());
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(plan.map((r) => r.kind).slice(0, 3)).toEqual(['review', 'portion', 'review']);
  });
});

describe('planReminders: city date differs from the device date', () => {
  const NOW5 = at(5, 7, 0);
  /** Seven days of city dates starting at `first`, Isha instants placed by `ishaDay(i)` on the device clock. */
  const cityDays = (first: number, ishaDay: (i: number) => number): PrayerDay[] =>
    Array.from({ length: 7 }, (_, i) => {
      const times = {} as PrayerDay['times'];
      for (const p of PRAYER_NAMES) times[p] = at(ishaDay(i), 12);
      times.Isha = at(ishaDay(i), 19, 0);
      return { date: `2026-12-${String(first + i).padStart(2, '0')}`, times };
    });
  const timeAt = (time: string) => prefs({ portion: portionOn({ kind: 'time', time }) });

  it('city a day behind: a done portion still skips the device\'s today (time anchor)', () => {
    const plan = planReminders(
      input({ now: NOW5, prefs: timeAt('21:30'), prayerDays: cityDays(4, (i) => 4 + i), portionDoneToday: true }),
    );
    expect(plan).toHaveLength(PORTION_DAYS - 1);
    expect(plan[0].fireAt).toEqual(at(6, 21, 30));
  });

  it('city a day behind: a done portion skips the device\'s today (prayer anchor)', () => {
    const isha = prefs({ portion: portionOn({ kind: 'prayer', prayer: 'Isha', after: 0 }) });
    const plan = planReminders(
      input({ now: NOW5, prefs: isha, prayerDays: cityDays(4, (i) => 4 + i), portionDoneToday: true }),
    );
    expect(plan[0]).toEqual({ kind: 'portion', fireAt: at(6, 19, 0), catchUp: false });
  });

  it('city a day ahead: today still gets its time-anchor reminder', () => {
    const plan = planReminders(
      input({ now: NOW5, prefs: timeAt('21:30'), prayerDays: cityDays(6, (i) => 6 + i), portionDoneToday: false }),
    );
    expect(plan).toHaveLength(PORTION_DAYS);
    expect(plan[0].fireAt).toEqual(at(5, 21, 30));
    expect(new Set(plan.map((r) => r.fireAt.getTime())).size).toBe(PORTION_DAYS);
  });

  it('city a day ahead: review counts follow the device calendar', () => {
    const review = prefs({ review: reviewOn({ kind: 'time', time: '20:00' }) });
    const plan = planReminders(
      input({
        now: NOW5,
        prefs: review,
        prayerDays: cityDays(6, (i) => 6 + i),
        due: { today: { total: 3, hifz: 0 }, tomorrow: null },
      }),
    );
    expect(plan).toEqual([{ kind: 'review', fireAt: at(5, 20, 0), due: 3, hifzFirst: false }]);
  });

  it('catchUp counts device days, not array offsets', () => {
    const isha = prefs({ portion: portionOn({ kind: 'prayer', prayer: 'Isha', after: 0 }) });
    // City days run a day ahead: first instant lands on device day +1.
    const plan = planReminders(input({ now: NOW5, prefs: isha, prayerDays: cityDays(6, (i) => 6 + i) }));
    expect(plan.map((r) => r.kind === 'portion' && r.catchUp)).toEqual([false, true, true, true, true, true]);
  });
});

describe('planReminders: invalid times', () => {
  it('skips a slot whose fireAt is an Invalid Date', () => {
    const broken = days.map((d, i) =>
      i === 1 ? { ...d, times: { ...d.times, Isha: new Date(NaN) } } : d,
    );
    const isha = prefs({ portion: portionOn({ kind: 'prayer', prayer: 'Isha', after: 15 }) });
    const plan = planReminders(input({ prefs: isha, prayerDays: broken }));
    expect(plan).toHaveLength(PORTION_DAYS - 1);
    expect(plan.every((r) => !Number.isNaN(r.fireAt.getTime()))).toBe(true);
  });

  it('skips an unparseable time anchor', () => {
    const bad = prefs({ portion: portionOn({ kind: 'time', time: 'xx:yy' }) });
    expect(planReminders(input({ prefs: bad }))).toEqual([]);
  });
});
