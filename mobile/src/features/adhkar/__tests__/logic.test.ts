import type { PrayerTimesByName } from '../../prayer/times';
import type { HisnItem } from '../types';
import { HISN } from '../hisn.generated';
import {
  adhkarSlotFor,
  adhkarSlotsFor,
  onlySlot,
  slotByClock,
  adhkarDay,
  AFTER_SALAH_MS,
  CH_AFTER_SALAH,
  CH_MORNING_EVENING,
  CH_SLEEP,
  chapterById,
  chaptersDone,
  counterState,
  firstOpenIndex,
  slotFor,
  slotsDone,
  stepsFor,
  suggestAdhkar,
  visibleItems,
} from '../logic';

const at = (h: number, m: number, s = 0) => new Date(2026, 11, 15, h, m, s);
const times: PrayerTimesByName = {
  Fajr: at(5, 30),
  Dhuhr: at(12, 15),
  Asr: at(15, 30),
  Maghrib: at(18, 0),
  Isha: at(19, 20),
};

describe('suggestAdhkar', () => {
  it('uses the chapter ids of the book', () => {
    expect([CH_AFTER_SALAH, CH_MORNING_EVENING, CH_SLEEP]).toEqual([25, 27, 28]);
    expect(AFTER_SALAH_MS).toBe(15 * 60_000);
  });

  it('suggests after-salah adhkar for 15 minutes from each prayer, then morning', () => {
    expect(suggestAdhkar(times, at(5, 30), null)).toEqual({ kind: 'afterSalah', chapterId: 25, slot: 'fajr' });
    expect(suggestAdhkar(times, at(5, 44, 59), null).kind).toBe('afterSalah');
    expect(suggestAdhkar(times, at(5, 45), null)).toEqual({ kind: 'morning', chapterId: 27, slot: 'morning' });
  });

  it('suggests morning until Dhuhr, then after-salah, then last or the book', () => {
    expect(suggestAdhkar(times, at(12, 0), null).kind).toBe('morning');
    expect(suggestAdhkar(times, at(12, 15), null)).toEqual({ kind: 'afterSalah', chapterId: 25, slot: 'dhuhr' });
    expect(suggestAdhkar(times, at(12, 30), 40)).toEqual({ kind: 'last', chapterId: 40, slot: null });
    expect(suggestAdhkar(times, at(12, 30), null)).toEqual({ kind: 'book', chapterId: null, slot: null });
    expect(suggestAdhkar(times, at(12, 30), 9999)).toEqual({ kind: 'book', chapterId: null, slot: null });
  });

  it('suggests evening from Asr, after-salah at Maghrib, then evening again', () => {
    expect(suggestAdhkar(times, at(15, 45), null)).toEqual({ kind: 'evening', chapterId: 27, slot: 'evening' });
    expect(suggestAdhkar(times, at(18, 5), null)).toEqual({ kind: 'afterSalah', chapterId: 25, slot: 'maghrib' });
    expect(suggestAdhkar(times, at(18, 20), null).kind).toBe('evening');
  });

  it('suggests sleep adhkar after Isha and through the night until Fajr', () => {
    expect(suggestAdhkar(times, at(19, 40), null)).toEqual({ kind: 'sleep', chapterId: 28, slot: null });
    expect(suggestAdhkar(times, at(2, 0), null).kind).toBe('sleep');
    expect(suggestAdhkar(times, at(5, 29), null).kind).toBe('sleep');
  });

  describe('with approximate times (a city in the phone\'s time zone, no fix)', () => {
    const approx = { approx: true };

    it('still suggests morning, evening and sleep', () => {
      expect(suggestAdhkar(times, at(8, 0), null, approx)).toEqual({ kind: 'morning', chapterId: 27, slot: 'morning' });
      expect(suggestAdhkar(times, at(16, 0), null, approx)).toEqual({ kind: 'evening', chapterId: 27, slot: 'evening' });
      expect(suggestAdhkar(times, at(21, 0), null, approx)).toEqual({ kind: 'sleep', chapterId: 28, slot: null });
      expect(suggestAdhkar(times, at(3, 0), null, approx)).toEqual({ kind: 'sleep', chapterId: 28, slot: null });
    });

    it('never offers the 15-minute after-salah window, which needs the real prayer time', () => {
      expect(suggestAdhkar(times, at(5, 35), null, approx).kind).toBe('morning'); // real times: afterSalah
      expect(suggestAdhkar(times, at(12, 20), 40, approx)).toEqual({ kind: 'last', chapterId: 40, slot: null });
      expect(suggestAdhkar(times, at(18, 5), null, approx).kind).toBe('evening');
      expect(suggestAdhkar(times, at(19, 25), null, approx).kind).toBe('sleep');
      for (const t of Object.values(times)) expect(suggestAdhkar(times, t, null, approx).kind).not.toBe('afterSalah');
    });

    it('is the same as real times everywhere outside the after-salah windows', () => {
      expect(suggestAdhkar(times, at(9, 0), null, approx)).toEqual(suggestAdhkar(times, at(9, 0), null));
      expect(suggestAdhkar(times, at(22, 0), null, approx)).toEqual(suggestAdhkar(times, at(22, 0), null));
    });

    it('is no different without times', () => {
      expect(suggestAdhkar(null, at(8, 0), 40, approx)).toEqual({ kind: 'last', chapterId: 40, slot: null });
    });
  });

  it('suggests the book when times are missing', () => {
    expect(suggestAdhkar(null, at(8, 0), null)).toEqual({ kind: 'book', chapterId: null, slot: null });
    expect(suggestAdhkar(null, at(8, 0), 40)).toEqual({ kind: 'last', chapterId: 40, slot: null });
  });
});

describe('visibleItems', () => {
  const ch = chapterById(27)!;
  const morningOnly = ch.items.filter((i) => i.slots?.length === 1 && i.slots[0] === 'morning');
  const eveningOnly = ch.items.filter((i) => i.slots?.length === 1 && i.slots[0] === 'evening');

  it('has morning-only and evening-only items to test against', () => {
    expect(morningOnly.length).toBeGreaterThan(0);
    expect(eveningOnly.length).toBeGreaterThan(0);
  });

  it('morning hides the evening-only items', () => {
    const shown = visibleItems(ch, 'morning');
    for (const i of eveningOnly) expect(shown).not.toContain(i);
    for (const i of morningOnly) expect(shown).toContain(i);
  });

  it('evening hides the morning-only items', () => {
    const shown = visibleItems(ch, 'evening');
    for (const i of morningOnly) expect(shown).not.toContain(i);
    for (const i of eveningOnly) expect(shown).toContain(i);
  });

  it('no slot shows every item', () => {
    expect(visibleItems(ch, null)).toEqual(ch.items);
  });

  describe('after salah (chapter 25)', () => {
    const after = chapterById(25)!;
    const [tahlilTen, askAfterFajr] = [after.items[6]!, after.items[7]!];

    it('keeps the ten tahlils for Fajr and Maghrib, as the book says', () => {
      expect(tahlilTen.slots).toEqual(['fajr', 'maghrib']);
      for (const slot of ['fajr', 'maghrib'] as const) expect(visibleItems(after, slot)).toContain(tahlilTen);
      for (const slot of ['dhuhr', 'asr', 'isha'] as const) expect(visibleItems(after, slot)).not.toContain(tahlilTen);
    });

    it('keeps the du’a said after the Fajr salam for Fajr', () => {
      expect(askAfterFajr.slots).toEqual(['fajr']);
      expect(visibleItems(after, 'fajr')).toContain(askAfterFajr);
      for (const slot of ['dhuhr', 'asr', 'maghrib', 'isha'] as const) expect(visibleItems(after, slot)).not.toContain(askAfterFajr);
    });

    it('shows everything else after every prayer, and the whole chapter without a slot', () => {
      expect(visibleItems(after, 'fajr')).toEqual(after.items);
      expect(visibleItems(after, 'dhuhr')).toEqual(after.items.slice(0, 6));
      expect(visibleItems(after, 'maghrib')).toEqual(after.items.slice(0, 7));
      expect(visibleItems(after, null)).toEqual(after.items);
    });
  });
});

describe('stepsFor', () => {
  const item = (id: number) => HISN.flatMap((c) => c.items).find((i) => i.id === id)!;

  it('turns a number into one step and keeps steps as they are', () => {
    expect(stepsFor({ id: 0, count: 3, parts: [] }, null)).toEqual([3]);
    expect(stepsFor({ id: 0, count: [33, 33, 34], parts: [] }, null)).toEqual([33, 33, 34]);
  });

  it('reads the count of the slot when the book gives one (25:5)', () => {
    const fifth = chapterById(25)!.items[4]!;
    expect(fifth).toBe(item(70));
    expect(stepsFor(fifth, 'fajr')).toEqual([3]);
    expect(stepsFor(fifth, 'maghrib')).toEqual([3]);
    expect(stepsFor(fifth, 'dhuhr')).toEqual([1]);
  });

  it('time-dependent count without slot', () => {
    expect(stepsFor(chapterById(25)!.items[4]!, null)).toEqual([1]);
  });
});

describe('counterState', () => {
  const steps = [33, 33, 34];

  it('starts at step 1', () => {
    expect(counterState(steps, 0)).toEqual({ step: 1, steps: 3, inStep: 0, stepTarget: 33, done: false });
  });

  it('moves to the next step when one is complete', () => {
    expect(counterState(steps, 10)).toMatchObject({ step: 1, inStep: 10, done: false });
    expect(counterState(steps, 33)).toEqual({ step: 2, steps: 3, inStep: 0, stepTarget: 33, done: false });
    expect(counterState(steps, 66)).toEqual({ step: 3, steps: 3, inStep: 0, stepTarget: 34, done: false });
  });

  it('is done at the total and clamps beyond it', () => {
    const done = counterState(steps, 100);
    expect(done.done).toBe(true);
    expect(counterState(steps, 101)).toEqual(done);
  });

  it('a single count of 1 is done after one tap', () => {
    expect(counterState([1], 0).done).toBe(false);
    expect(counterState([1], 1).done).toBe(true);
  });
});

describe('chapterById', () => {
  it('finds a chapter by its hisnmuslim id', () => {
    expect(chapterById(27)?.id).toBe(27);
    expect(chapterById(9999)).toBeUndefined();
  });
});

describe('adhkarDay', () => {
  const day = (y: number, mo: number, d: number): PrayerTimesByName => ({
    Fajr: new Date(y, mo, d, 5, 30),
    Dhuhr: new Date(y, mo, d, 12, 15),
    Asr: new Date(y, mo, d, 15, 30),
    Maghrib: new Date(y, mo, d, 18, 0),
    Isha: new Date(y, mo, d, 19, 20),
  });
  const dec16 = day(2026, 11, 16);

  it('keeps the night with the day before until Fajr', () => {
    expect(adhkarDay(new Date(2026, 11, 16, 0, 30), dec16)).toBe('2026-12-15');
    expect(adhkarDay(new Date(2026, 11, 16, 5, 29, 59), dec16)).toBe('2026-12-15');
  });

  it('starts the new day at Fajr', () => {
    expect(adhkarDay(new Date(2026, 11, 16, 5, 30), dec16)).toBe('2026-12-16');
    expect(adhkarDay(new Date(2026, 11, 16, 22, 0), dec16)).toBe('2026-12-16');
  });

  it('is the calendar day just before midnight', () => {
    expect(adhkarDay(new Date(2026, 11, 15, 23, 59), day(2026, 11, 15))).toBe('2026-12-15');
  });

  it('crosses a month and a year back', () => {
    expect(adhkarDay(new Date(2027, 0, 1, 0, 30), day(2027, 0, 1))).toBe('2026-12-31');
    expect(adhkarDay(new Date(2026, 2, 1, 1, 0), day(2026, 2, 1))).toBe('2026-02-28');
  });

  it('is the calendar day without prayer times', () => {
    expect(adhkarDay(new Date(2026, 11, 16, 0, 30), null)).toBe('2026-12-16');
  });
});

describe('adhkarSlotFor: the slots the day records', () => {
  it('names morning and evening of chapter 27 only', () => {
    expect(CH_MORNING_EVENING).toBe(27);
    expect(adhkarSlotFor(27, 'morning')).toBe('morning');
    expect(adhkarSlotFor(27, 'evening')).toBe('evening');
  });

  it('is null for other chapters, prayers and nothing', () => {
    expect(adhkarSlotFor(1, 'morning')).toBeNull();
    expect(adhkarSlotFor(CH_AFTER_SALAH, 'fajr')).toBeNull();
    expect(adhkarSlotFor(27, 'fajr')).toBeNull();
    expect(adhkarSlotFor(27, null)).toBeNull();
  });
});

describe('adhkarSlotsFor: what finishing a chapter records', () => {
  it('is the one slot read, or both halves when all of chapter 27 was', () => {
    expect(adhkarSlotsFor(27, 'morning')).toEqual(['morning']);
    expect(adhkarSlotsFor(27, 'evening')).toEqual(['evening']);
    expect(adhkarSlotsFor(27, null)).toEqual(['morning', 'evening']);
  });

  it('is empty for other chapters and prayers', () => {
    expect(adhkarSlotsFor(1, null)).toEqual([]);
    expect(adhkarSlotsFor(1, 'morning')).toEqual([]);
    expect(adhkarSlotsFor(CH_AFTER_SALAH, 'fajr')).toEqual([]);
    expect(adhkarSlotsFor(27, 'fajr')).toEqual([]);
  });
});

describe('slotFor', () => {
  it('takes morning and evening for chapter 27 only', () => {
    expect(slotFor(CH_MORNING_EVENING, 'morning')).toBe('morning');
    expect(slotFor(CH_MORNING_EVENING, 'evening')).toBe('evening');
    expect(slotFor(CH_MORNING_EVENING, 'fajr')).toBeNull();
    expect(slotFor(CH_SLEEP, 'morning')).toBeNull();
  });

  it('takes a prayer for chapter 25 only', () => {
    expect(slotFor(CH_AFTER_SALAH, 'maghrib')).toBe('maghrib');
    expect(slotFor(CH_AFTER_SALAH, 'morning')).toBeNull();
  });

  it('drops anything else from the route', () => {
    for (const raw of [undefined, '', 'Morning', ['morning'], 3, 'constructor']) expect(slotFor(CH_MORNING_EVENING, raw)).toBeNull();
  });
});

describe('firstOpenIndex', () => {
  const ch = chapterById(CH_MORNING_EVENING)!;
  const items = visibleItems(ch, 'morning');
  const full = (i: number) => stepsFor(items[i]!, 'morning').reduce((a, b) => a + b, 0);

  it('opens at the first dhikr not yet done', () => {
    expect(firstOpenIndex(items, 'morning', {})).toBe(0);
    expect(firstOpenIndex(items, 'morning', { [items[0]!.id]: full(0), [items[1]!.id]: full(1) })).toBe(2);
    expect(firstOpenIndex(items, 'morning', { [items[0]!.id]: full(0) - 1 })).toBe(0);
  });

  it('opens at the first page when every dhikr is done', () => {
    const taps = Object.fromEntries(items.map((it, i) => [it.id, full(i)]));
    expect(firstOpenIndex(items, 'morning', taps)).toBe(0);
  });
});

describe('chaptersDone: the chapters read right through on a day', () => {
  const DAY = '2026-12-15';
  const all = (id: number, short = 0) => {
    const items = chapterById(id)!.items;
    return Object.fromEntries(
      items.map((it, i) => [it.id, stepsFor(it, null).reduce((a, b) => a + b, 0) - (i === items.length - 1 ? short : 0)]),
    );
  };

  it('is empty with nothing read', () => {
    expect(chaptersDone({}, DAY)).toEqual([]);
  });

  it('lists a chapter once every dhikr in it is counted out, in ascending order', () => {
    expect(chaptersDone({ [`${DAY}:28`]: all(28), [`${DAY}:1`]: all(1) }, DAY)).toEqual([1, 28]);
  });

  it('leaves out a chapter with one count still to go', () => {
    expect(chaptersDone({ [`${DAY}:1`]: all(1, 1) }, DAY)).toEqual([]);
  });

  it('leaves out other days, a slot’s own tally, and keys that name no chapter', () => {
    const progress = {
      '2026-12-14:1': all(1),
      [`${DAY}:27:morning`]: all(27),
      [`${DAY}:99999`]: { 1: 5 },
      [`${DAY}:abc`]: { 1: 5 },
      [`${DAY}0:1`]: all(1),
    };
    expect(chaptersDone(progress, DAY)).toEqual([]);
  });

  it('counts more taps than asked for as done', () => {
    const over = Object.fromEntries(Object.entries(all(1)).map(([k, v]) => [k, v + 3]));
    expect(chaptersDone({ [`${DAY}:1`]: over }, DAY)).toEqual([1]);
  });
});

describe('slotByClock: which half of the morning and evening chapter to open first', () => {
  const at = (h: number, m = 0, day = 15) => new Date(2026, 11, day, h, m);
  const times = { Fajr: at(5, 30), Asr: at(15, 0) };

  it('with times: morning from Fajr to Asr, evening from Asr', () => {
    expect(slotByClock(times, at(5, 30))).toBe('morning');
    expect(slotByClock(times, at(12, 0))).toBe('morning');
    expect(slotByClock(times, at(14, 59))).toBe('morning');
    expect(slotByClock(times, at(15, 0))).toBe('evening');
    expect(slotByClock(times, at(23, 0))).toBe('evening');
  });

  it('with times: past midnight and before Fajr is still evening', () => {
    expect(slotByClock(times, at(0, 30, 16))).toBe('evening');
    expect(slotByClock(times, at(4, 59, 16))).toBe('evening');
    // The next Fajr arrives (the times are then the new day's).
    expect(slotByClock({ Fajr: at(5, 31, 16), Asr: at(15, 1, 16) }, at(5, 31, 16))).toBe('morning');
  });

  it('follows the real Asr, however early or late it falls', () => {
    const late = { Fajr: at(4, 0), Asr: at(17, 30) };
    expect(slotByClock(late, at(16, 0))).toBe('morning');
    expect(slotByClock(late, at(17, 30))).toBe('evening');
  });

  it('without times: evening from 15:00 until 04:00', () => {
    expect(slotByClock(null, at(3, 59))).toBe('evening');
    expect(slotByClock(null, at(4, 0))).toBe('morning');
    expect(slotByClock(null, at(14, 59))).toBe('morning');
    expect(slotByClock(null, at(15, 0))).toBe('evening');
    expect(slotByClock(null, at(0, 0))).toBe('evening');
  });
});

describe('slotsDone: chapter 27 read right through in the morning and in the evening', () => {
  const DAY = '2026-12-15';
  const ch = chapterById(CH_MORNING_EVENING)!;
  const tapsFor = (slot: 'morning' | 'evening', short = 0) => {
    const items = visibleItems(ch, slot);
    return Object.fromEntries(
      items.map((it, i) => [it.id, stepsFor(it, slot).reduce((a, b) => a + b, 0) - (i === items.length - 1 ? short : 0)]),
    );
  };

  it('is neither with nothing read', () => {
    expect(slotsDone({}, DAY)).toEqual({ morning: false, evening: false });
  });

  it('marks each slot on its own', () => {
    expect(slotsDone({ [`${DAY}:27:morning`]: tapsFor('morning') }, DAY)).toEqual({ morning: true, evening: false });
    expect(slotsDone({ [`${DAY}:27:evening`]: tapsFor('evening') }, DAY)).toEqual({ morning: false, evening: true });
    const both = { [`${DAY}:27:morning`]: tapsFor('morning'), [`${DAY}:27:evening`]: tapsFor('evening') };
    expect(slotsDone(both, DAY)).toEqual({ morning: true, evening: true });
  });

  it('needs every dhikr the slot shows, counted to its end', () => {
    expect(slotsDone({ [`${DAY}:27:morning`]: tapsFor('morning', 1) }, DAY).morning).toBe(false);
    const missing = tapsFor('morning');
    delete missing[visibleItems(ch, 'morning')[0]!.id];
    expect(slotsDone({ [`${DAY}:27:morning`]: missing }, DAY).morning).toBe(false);
  });

  it('is not fooled by the other slot, another day or the whole-chapter tally', () => {
    // The morning-only items are not in the evening, so evening taps alone never finish the morning.
    expect(slotsDone({ [`${DAY}:27:evening`]: tapsFor('evening') }, DAY).morning).toBe(false);
    expect(slotsDone({ ['2026-12-14:27:morning']: tapsFor('morning') }, DAY).morning).toBe(false);
    const whole = Object.fromEntries(ch.items.map((it) => [it.id, stepsFor(it, null).reduce((a, b) => a + b, 0)]));
    expect(slotsDone({ [`${DAY}:27`]: whole }, DAY)).toEqual({ morning: false, evening: false });
  });

  it('counts a slot at its own counts, not the default ones', () => {
    const own = visibleItems(ch, 'evening').filter((it) => it.countBySlot?.evening);
    // Whatever the book varies by slot, a tally of the default counts must not finish a slot it falls short of.
    if (own.length === 0) return;
    const defaults = Object.fromEntries(visibleItems(ch, 'evening').map((it) => [it.id, stepsFor(it, null).reduce((a, b) => a + b, 0)]));
    const asSlot = slotsDone({ [`${DAY}:27:evening`]: defaults }, DAY).evening;
    const need = visibleItems(ch, 'evening').every((it) => stepsFor(it, 'evening').reduce((a, b) => a + b, 0) <= defaults[it.id]!);
    expect(asSlot).toBe(need);
  });
});

describe('onlySlot', () => {
  const ch = chapterById(CH_MORNING_EVENING)!;
  const item = (slots?: ('morning' | 'evening')[]) => ({ id: 1, count: 1, parts: [], ...(slots ? { slots } : {}) }) as unknown as HisnItem;

  it('names the half of the day only when the whole chapter is read and the book limits the item to one half', () => {
    expect(onlySlot(item(['morning']), null)).toBe('morning');
    expect(onlySlot(item(['evening']), null)).toBe('evening');
  });

  it('names nothing for an item said at both times, or one with no slots', () => {
    expect(onlySlot(item(['morning', 'evening']), null)).toBeNull();
    expect(onlySlot(item(), null)).toBeNull();
  });

  it('names nothing once a half is chosen', () => {
    expect(onlySlot(item(['morning']), 'morning')).toBeNull();
    expect(onlySlot(item(['evening']), 'evening')).toBeNull();
  });

  it('finds both kinds in chapter 27 of the book, so the label has something to say', () => {
    const only = ch.items.map((i) => onlySlot(i, null)).filter(Boolean);
    expect(only).toContain('morning');
    expect(only).toContain('evening');
  });
});
