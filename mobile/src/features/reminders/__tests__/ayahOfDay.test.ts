import type { Verse } from '../../../api/types';
import type { PrayerDay } from '../../prayer/schedule';
import { copy } from '../../../copy';
import {
  AYAH_OF_DAY_DEFAULTS, AYAH_OF_DAY_LOOKAHEAD, AYAH_OF_DAY_MAX_CHARS, AYAH_OF_DAY_SOURCES, ayahDatesToLoad, ayahKeysForDate, ayahKeysToLoad,
  ayahNotification, chapterFromPath, isAyahOfDayData, reflectionKeys, planAyahOfDay, savedAyahKeys, savedOptions, savedSent, sentAfter, useAyahOfDay,
} from '../ayahOfDay';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-notifications', () => ({}));

const verse = (n: number, meaning: string) =>
  ({ verseKey: `2:${n}`, verseNumber: n, translations: [{ resourceId: 20, text: meaning }] }) as unknown as Verse;
const day = (date: string) =>
  ({ date, times: { Fajr: new Date(`${date}T05:00:00Z`), Isha: new Date(`${date}T19:00:00Z`) } }) as unknown as PrayerDay;
const meaningOf = (v: Verse) => v.translations[0].text;
const days = ['2026-12-07', '2026-12-08', '2026-12-09'].map(day);
const verses = [verse(1, 'one'), verse(2, 'x'.repeat(AYAH_OF_DAY_MAX_CHARS + 1)), verse(3, 'three'), verse(4, ''), verse(5, 'five')];

describe('ayah of the day', () => {
  it('reads the surah from the last reader path, or falls back to the first', () => {
    expect(chapterFromPath('/reader/36?verse=5')).toBe(36);
    expect(chapterFromPath('/reader/tafsir?key=1:1')).toBe(1);
    expect(chapterFromPath('/reader/999')).toBe(1);
    expect(chapterFromPath(null)).toBe(1);
  });

  it('plans one short ayah a day, 15 minutes after Fajr, a different one each day', () => {
    const plan = planAyahOfDay({ now: new Date('2026-12-07T00:00:00Z'), prayerDays: days, verses, surahName: 'Al-Baqarah', meaningOf });
    expect(plan.map((p) => p.fireAt.toISOString())).toEqual([
      '2026-12-07T05:15:00.000Z', '2026-12-08T05:15:00.000Z', '2026-12-09T05:15:00.000Z',
    ]);
    expect(new Set(plan.map((p) => p.verseKey)).size).toBe(3);
    // Long and empty meanings are passed over.
    expect(plan.every((p) => ['2:1', '2:3', '2:5'].includes(p.verseKey))).toBe(true);
  });

  it('keeps the same ayah for a date when planned again, and skips a time already past', () => {
    const first = planAyahOfDay({ now: new Date('2026-12-07T00:00:00Z'), prayerDays: days, verses, surahName: 'Al-Baqarah', meaningOf });
    const later = planAyahOfDay({ now: new Date('2026-12-07T06:00:00Z'), prayerDays: days, verses, surahName: 'Al-Baqarah', meaningOf });
    expect(later.map((p) => p.verseKey)).toEqual(first.slice(1).map((p) => p.verseKey));
  });

  it('carries the fetched meaning, the reference and a route to that ayah', () => {
    const [p] = planAyahOfDay({ now: new Date('2026-12-07T00:00:00Z'), prayerDays: days.slice(0, 1), verses: [verse(3, 'three')], surahName: 'Al-Baqarah', meaningOf });
    expect(p.body).toContain('three');
    expect(p.body).toContain('Al-Baqarah');
    expect(p.data).toEqual({ jariyaAyahOfDay: true, route: '/reader/2?verse=3' });
    expect(isAyahOfDayData(p.data)).toBe(true);
    expect(isAyahOfDayData({ jariyaAyahOfDay: true, route: '/settings' })).toBe(false);
  });

  it('fires after the chosen prayer, by the chosen minutes, only on the chosen days', () => {
    // 7 December 2026 is a Monday; Tuesday is switched off.
    const options = { ...AYAH_OF_DAY_DEFAULTS, prayer: 'Isha' as const, after: 30, days: [true, true, false, true, true, true, true] };
    const plan = planAyahOfDay({ now: new Date('2026-12-07T00:00:00Z'), prayerDays: days, verses, surahName: 'Al-Baqarah', meaningOf, options });
    expect(plan.map((p) => p.fireAt.toISOString())).toEqual(['2026-12-07T19:30:00.000Z', '2026-12-09T19:30:00.000Z']);
    expect(planAyahOfDay({ now: new Date('2026-12-07T00:00:00Z'), prayerDays: days, verses, surahName: 'x', meaningOf, options: { ...options, days: Array(7).fill(false) } })).toEqual([]);
  });

  it('can hide the ayah on the lock screen, or leave out the reference', () => {
    const base = { now: new Date('2026-12-07T00:00:00Z'), prayerDays: days.slice(0, 1), verses: [verse(3, 'three')], surahName: 'Al-Baqarah', meaningOf };
    const [hidden] = planAyahOfDay({ ...base, options: { ...AYAH_OF_DAY_DEFAULTS, hideOnLock: true } });
    expect(hidden.body).toBe(copy.ayahOfDayReady);
    expect(hidden.data.route).toBe('/reader/2?verse=3');
    const [bare] = planAyahOfDay({ ...base, options: { ...AYAH_OF_DAY_DEFAULTS, showRef: false } });
    expect(bare.body).toBe('three');
  });

  it('toggles one day at a time and keeps the other choices', () => {
    useAyahOfDay.setState({ ...AYAH_OF_DAY_DEFAULTS });
    useAyahOfDay.getState().toggleDay(5);
    useAyahOfDay.getState().setOptions({ after: 60 });
    const { days: chosen, after, prayer } = useAyahOfDay.getState();
    expect(chosen).toEqual([true, true, true, true, true, false, true]);
    expect([after, prayer]).toEqual([60, 'Fajr']);
    useAyahOfDay.setState({ ...AYAH_OF_DAY_DEFAULTS });
  });

  it('at a set time, fires at that time on this device, only on the chosen days', () => {
    // 7 December 2026 is a Monday; Tuesday is switched off. No prayer times are needed.
    const options = { ...AYAH_OF_DAY_DEFAULTS, when: 'time' as const, time: '21:45', days: [true, true, false, true, true, true, true] };
    const plan = planAyahOfDay({ now: new Date(2026, 11, 7, 8, 0), prayerDays: [], verses, surahName: 'Al-Baqarah', meaningOf, options });
    // One a day for the coming week, less the Tuesday: never more than before.
    expect(plan).toHaveLength(6);
    expect(plan.map((p) => [p.fireAt.getDate(), p.fireAt.getHours(), p.fireAt.getMinutes()])).toEqual([
      [7, 21, 45], [9, 21, 45], [10, 21, 45], [11, 21, 45], [12, 21, 45], [13, 21, 45],
    ]);
    expect(plan.some((p) => p.fireAt.getDay() === 2)).toBe(false);
    // A time already past today starts tomorrow; the prayer and delay are not used.
    const late = planAyahOfDay({ now: new Date(2026, 11, 7, 22, 0), prayerDays: days, verses, surahName: 'x', meaningOf, options: { ...options, days: Array(7).fill(true) } });
    expect(late.map((p) => p.fireAt.getDate())).toEqual([8, 9, 10, 11, 12, 13]);
    // The same date gets the same ayah whenever it is planned.
    const nextDay = planAyahOfDay({ now: new Date(2026, 11, 8, 1, 0), prayerDays: [], verses, surahName: 'x', meaningOf, options: { ...options, days: Array(7).fill(true) } });
    expect(nextDay[0].fireAt.getDate()).toBe(8);
    expect(nextDay[0].verseKey).toBe(late[0].verseKey);
  });

  it('loads options saved before the set time and the source existed', () => {
    const old = { enabled: true, prayer: 'Isha', after: 30, days: [true, false, true, true, true, true, true], hideOnLock: true, showRef: false };
    expect(savedOptions(old)).toEqual({
      when: 'prayer', prayer: 'Isha', after: 30, time: '07:00', source: 'reading',
      days: [true, false, true, true, true, true, true], hideOnLock: true, showRef: false,
      // The choices added later take what everyone had before they existed.
      shortOnly: true, noRepeat: true, show: 'meaning', sound: 'soft', opens: 'reader',
    });
    expect(savedOptions(null)).toEqual(AYAH_OF_DAY_DEFAULTS);
    // New fields are kept when valid and dropped when not.
    expect(savedOptions({ when: 'time', time: '18:30', source: 'any' })).toMatchObject({ when: 'time', time: '18:30', source: 'any' });
    expect(savedOptions({ when: 'noon', time: '7:05', source: 'web' })).toMatchObject({ when: 'prayer', time: '07:00', source: 'reading' });
  });

  it('restores an older save through the store without losing it', async () => {
    const AsyncStorage = require('@react-native-async-storage/async-storage');
    await AsyncStorage.setItem('jariya.ayah-of-day', JSON.stringify({ state: { enabled: true, prayer: 'Asr', after: 60, days: Array(7).fill(true), hideOnLock: false, showRef: true }, version: 0 }));
    await useAyahOfDay.persist.rehydrate();
    expect(useAyahOfDay.getState()).toMatchObject({ enabled: true, when: 'prayer', prayer: 'Asr', after: 60, time: '07:00', source: 'reading' });
    useAyahOfDay.setState({ ...AYAH_OF_DAY_DEFAULTS, enabled: false });
  });

  describe('sources', () => {
    const chapters = [{ id: 1, versesCount: 7 }, { id: 2, versesCount: 286 }, { id: 3, versesCount: 200 }];
    const at = (key: string, meaning: string) => ({ verseKey: key, translations: [{ resourceId: 20, text: meaning }] }) as unknown as Verse;
    const base = { now: new Date('2026-12-07T00:00:00Z'), prayerDays: days, verses, meaningOf, surahName: (n: number) => `Surah ${n}` };

    it('what I am reading: plans from the surah, as before, and offers no lookups', () => {
      expect(ayahKeysForDate({ source: 'reading', date: '2026-12-07', saved: ['2:255'], chapters })).toEqual([]);
      const plan = planAyahOfDay({ ...base, options: { ...AYAH_OF_DAY_DEFAULTS, source: 'reading' } });
      expect(plan.map((p) => p.verseKey)).toEqual(planAyahOfDay({ ...base, surahName: 'Al-Baqarah' }).map((p) => p.verseKey));
      expect(plan[0].body).toContain('Surah 2');
    });

    it('my saved ayahs: bookmarks and highlights as one list, a different one each day', () => {
      const saved = savedAyahKeys(['36:58', '2:255', 'page:4'], ['2:255', '1:5', '115:1', '3:0']);
      expect(saved).toEqual(['1:5', '2:255', '36:58']);
      const found = new Map(saved.map((k) => [k, at(k, `meaning of ${k}`)]));
      const sourced = { keysFor: (date: string) => ayahKeysForDate({ source: 'saved', date, saved, chapters }), verseOf: (k: string) => found.get(k) };
      const plan = planAyahOfDay({ ...base, options: { ...AYAH_OF_DAY_DEFAULTS, source: 'saved' }, sourced });
      expect(new Set(plan.map((p) => p.verseKey)).size).toBe(3);
      expect(plan.every((p) => saved.includes(p.verseKey))).toBe(true);
      const first = plan[0];
      expect(first.body).toBe(`meaning of ${first.verseKey}\n${copy.ayahRef(`Surah ${first.verseKey.split(':')[0]}`, Number(first.verseKey.split(':')[1]))}`);
      expect(first.data.route).toBe(`/reader/${first.verseKey.split(':')[0]}?verse=${first.verseKey.split(':')[1]}`);
      // Planned again later, a date keeps its ayah.
      const again = planAyahOfDay({ ...base, now: new Date('2026-12-07T06:00:00Z'), options: { ...AYAH_OF_DAY_DEFAULTS, source: 'saved' }, sourced });
      expect(again.map((p) => p.verseKey)).toEqual(plan.slice(1).map((p) => p.verseKey));
    });

    it('my saved ayahs: a long one is passed over for the next, and nothing saved falls back to the surah', () => {
      const saved = ['1:5', '2:255', '36:58'];
      const long = 'x'.repeat(AYAH_OF_DAY_MAX_CHARS + 1);
      const keysFor = (date: string) => ayahKeysForDate({ source: 'saved', date, saved, chapters });
      const [startsWith] = keysFor('2026-12-07');
      const found = new Map(saved.map((k) => [k, at(k, k === startsWith ? long : 'short')]));
      const [p] = planAyahOfDay({ ...base, prayerDays: days.slice(0, 1), options: { ...AYAH_OF_DAY_DEFAULTS, source: 'saved' }, sourced: { keysFor, verseOf: (k) => found.get(k) } });
      expect(p.verseKey).toBe(keysFor('2026-12-07')[1]);

      expect(ayahKeysForDate({ source: 'saved', date: '2026-12-07', saved: [], chapters })).toEqual([]);
      const empty = planAyahOfDay({ ...base, options: { ...AYAH_OF_DAY_DEFAULTS, source: 'saved' }, sourced: { keysFor: () => [], verseOf: () => undefined } });
      expect(empty.map((e) => e.verseKey)).toEqual(planAyahOfDay({ ...base }).map((e) => e.verseKey));
    });

    it('any ayah: real ayah keys from the surah lengths, the same for a date every time', () => {
      const keys = ayahKeysForDate({ source: 'any', date: '2026-12-07', saved: [], chapters });
      expect(keys).toHaveLength(AYAH_OF_DAY_LOOKAHEAD);
      expect(keys).toEqual(ayahKeysForDate({ source: 'any', date: '2026-12-07', saved: [], chapters }));
      for (const key of keys) {
        const [c, v] = key.split(':').map(Number);
        const chapter = chapters.find((x) => x.id === c);
        expect(chapter).toBeTruthy();
        expect(v >= 1 && v <= (chapter?.versesCount ?? 0)).toBe(true);
      }
      // The next day starts where this day's second try is, so a week shares its lookups.
      expect(ayahKeysForDate({ source: 'any', date: '2026-12-08', saved: [], chapters })[0]).toBe(keys[1]);
      const load = ayahKeysToLoad({ source: 'any', from: new Date(2026, 11, 7, 9), saved: [], chapters });
      expect(load.length).toBeLessThanOrEqual(9 + AYAH_OF_DAY_LOOKAHEAD - 1);
      expect(keys.every((k) => load.includes(k))).toBe(true);
      expect(ayahKeysForDate({ source: 'any', date: '2026-12-07', saved: [], chapters: [] })).toEqual([]);

      const found = new Map(load.map((k) => [k, at(k, `meaning of ${k}`)]));
      const sourced = { keysFor: (date: string) => ayahKeysForDate({ source: 'any', date, saved: [], chapters }), verseOf: (k: string) => found.get(k) };
      const plan = planAyahOfDay({ ...base, options: { ...AYAH_OF_DAY_DEFAULTS, source: 'any' }, sourced });
      expect(plan.map((p) => p.verseKey)).toEqual(days.map((d) => ayahKeysForDate({ source: 'any', date: d.date, saved: [], chapters })[0]));
      expect(plan[0].body).toContain(`meaning of ${plan[0].verseKey}`);
    });

    it('any ayah: when nothing could be fetched, each day falls back to the surah being read', () => {
      const sourced = { keysFor: (date: string) => ayahKeysForDate({ source: 'any', date, saved: [], chapters }), verseOf: () => undefined };
      const plan = planAyahOfDay({ ...base, options: { ...AYAH_OF_DAY_DEFAULTS, source: 'any' }, sourced });
      expect(plan).toHaveLength(3);
      expect(plan.map((p) => p.verseKey)).toEqual(planAyahOfDay({ ...base }).map((p) => p.verseKey));
      // A verse returned under the wrong key is never shown in place of the one asked for.
      const wrong = planAyahOfDay({ ...base, options: { ...AYAH_OF_DAY_DEFAULTS, source: 'any' }, sourced: { ...sourced, verseOf: () => at('9:9', 'other') } });
      expect(wrong.some((p) => p.verseKey === '9:9')).toBe(false);
    });

    describe("today's reflection", () => {
      const reflections = { '2026-12-07': { from: '94:5', to: '94:6' }, '2026-12-08': { from: '13:28', to: '13:28' }, '2026-12-09': { from: '2:286', to: '2:286' } };
      const all = new Map(['94:5', '94:6', '13:28', '2:286'].map((k) => [k, { ...at(k, `meaning of ${k}`), textUthmani: 'ARABIC' } as Verse]));
      const sourcedWith = (found: Map<string, Verse>) => ({
        keysFor: (date: string) => ayahKeysForDate({ source: 'reflection', date, saved: [], chapters, reflections }),
        verseOf: (k: string) => found.get(k),
      });
      const options = { ...AYAH_OF_DAY_DEFAULTS, source: 'reflection' as const };

      it('is the fourth choice, and its ayat are every ayah of that date’s reflection', () => {
        expect(AYAH_OF_DAY_SOURCES).toEqual(['reading', 'saved', 'any', 'reflection']);
        expect(reflectionKeys({ from: '94:5', to: '94:6' })).toEqual(['94:5', '94:6']);
        expect(reflectionKeys({ from: '13:28', to: '13:28' })).toEqual(['13:28']);
        // Malformed, backwards or across two surahs: nothing.
        expect(reflectionKeys({ from: '94:6', to: '94:5' })).toEqual([]);
        expect(reflectionKeys({ from: '2:286', to: '3:1' })).toEqual([]);
        expect(reflectionKeys({ from: 'x', to: '1:1' })).toEqual([]);
        expect(reflectionKeys(undefined)).toEqual([]);
        expect(ayahKeysForDate({ source: 'reflection', date: '2026-12-10', saved: ['2:255'], chapters, reflections })).toEqual([]);
        expect(ayahKeysToLoad({ source: 'reflection', from: new Date(2026, 11, 7, 9), days: 2, saved: [], chapters, reflections }))
          .toEqual(['94:5', '94:6', '13:28', '2:286']);
        expect(ayahDatesToLoad(new Date(2026, 11, 7, 9), 1)).toEqual(['2026-12-06', '2026-12-07', '2026-12-08']);
      });

      it('sends each day its reflection, translation only, with the range named', () => {
        const plan = planAyahOfDay({ ...base, options: { ...options, show: 'both' }, sourced: sourcedWith(all) });
        expect(plan.map((p) => p.verseKey)).toEqual(['94:5', '13:28', '2:286']);
        expect(plan[0].body).toBe(`meaning of 94:5 meaning of 94:6\n${copy.ayahRangeRef('Surah 94', 5, 6)}`);
        expect(plan[1].body).toBe(`meaning of 13:28\n${copy.ayahRef('Surah 13', 28)}`);
        expect(plan.some((p) => p.body.includes('ARABIC'))).toBe(false);
        expect(plan[0].data).toEqual({ jariyaAyahOfDay: true, route: '/reader/94?verse=5' });
      });

      it('is sent even when long or sent lately, since it is the same for everyone that day', () => {
        const long = new Map(all);
        long.set('13:28', at('13:28', 'y'.repeat(AYAH_OF_DAY_MAX_CHARS + 1)));
        const sent = { '2026-12-01': '13:28' };
        const plan = planAyahOfDay({ ...base, options: { ...options, shortOnly: true, noRepeat: true }, sourced: sourcedWith(long), sent });
        expect(plan[1].verseKey).toBe('13:28');
      });

      it('falls back to the surah being read when a day has no reflection or one of its ayat is missing', () => {
        const partial = new Map(all);
        partial.delete('94:6');
        const plan = planAyahOfDay({ ...base, options, sourced: sourcedWith(partial) });
        expect(plan[0].verseKey.startsWith('2:')).toBe(true);
        expect(plan[0].verseKey).not.toBe('94:5');
        expect(plan[1].verseKey).toBe('13:28');
        const none = planAyahOfDay({ ...base, options, sourced: { keysFor: () => [], verseOf: () => undefined } });
        expect(none).toHaveLength(3);
        expect(none.every((p) => p.verseKey.startsWith('2:'))).toBe(true);
      });

      it('hides the words on the lock screen when asked, like any ayah of the day', () => {
        const [p] = planAyahOfDay({ ...base, prayerDays: days.slice(0, 1), options: { ...options, hideOnLock: true }, sourced: sourcedWith(all) });
        expect(p.body).toBe(copy.ayahOfDayReady);
      });
    });
  });

  it('plans nothing when no ayah is short enough', () => {
    expect(planAyahOfDay({ now: new Date('2026-12-07T00:00:00Z'), prayerDays: days, verses: [verses[1]], surahName: 'x', meaningOf })).toEqual([]);
  });

  describe('the newer choices', () => {
    afterEach(() => useAyahOfDay.setState({ ...AYAH_OF_DAY_DEFAULTS, sent: {} }));

    it('keeps valid saved values and drops the rest', () => {
      expect(savedOptions({ shortOnly: false, noRepeat: false, show: 'both', sound: 'silent', opens: 'tafsir' })).toMatchObject({
        shortOnly: false, noRepeat: false, show: 'both', sound: 'silent', opens: 'tafsir',
      });
      expect(savedOptions({ show: 'picture', sound: 'loud', opens: 'web' })).toMatchObject({ show: 'meaning', sound: 'soft', opens: 'reader' });
      expect(savedSent({ '2026-12-01': '2:3', bad: '2:3', '2026-12-02': 'nope' })).toEqual({ '2026-12-01': '2:3' });
    });

    it('shows the Arabic, the meaning or both, with the sound and the tap target chosen', () => {
      const v = { verseKey: '2:3', textUthmani: 'ARABIC' };
      const base = { hideOnLock: false, showRef: false, sound: 'soft' as const, opens: 'reader' as const };
      expect(ayahNotification({ verse: v, meaning: 'm', surahName: 's', options: { ...base, show: 'meaning' } }).body).toBe('m');
      expect(ayahNotification({ verse: v, meaning: 'm', surahName: 's', options: { ...base, show: 'arabic' } }).body).toBe('ARABIC');
      expect(ayahNotification({ verse: v, meaning: 'm', surahName: 's', options: { ...base, show: 'both' } }).body).toBe('ARABIC\nm');
      // An ayah fetched without its Arabic falls back to the meaning.
      expect(ayahNotification({ verse: { verseKey: '2:3', textUthmani: '' }, meaning: 'm', surahName: 's', options: { ...base, show: 'arabic' } }).body).toBe('m');
      const silent = ayahNotification({ verse: v, meaning: 'm', surahName: 's', options: { ...base, show: 'meaning', sound: 'silent', opens: 'words' } });
      expect(silent.sound).toBe(false);
      expect(silent.data.route).toBe('/reader/ayah-words?key=2:3');
      expect(isAyahOfDayData(silent.data)).toBe(true);
      const tafsir = ayahNotification({ verse: v, meaning: 'm', surahName: 's', options: { ...base, show: 'meaning', opens: 'tafsir' } });
      expect(tafsir.data.route).toBe('/reader/tafsir?key=2:3');
      expect(isAyahOfDayData(tafsir.data)).toBe(true);
    });

    it('with "short ayahs only" off, a long ayah can be sent', () => {
      const plan = planAyahOfDay({
        now: new Date('2026-12-07T00:00:00Z'), prayerDays: days, verses: [verses[1]], surahName: 'x', meaningOf,
        options: { ...AYAH_OF_DAY_DEFAULTS, shortOnly: false },
      });
      expect(plan.map((p) => p.verseKey)).toEqual(['2:2', '2:2', '2:2']);
    });

    it('with "no repeats" on, an ayah sent in the last 30 days is passed over while another can be sent', () => {
      const short = [verse(1, 'one'), verse(3, 'three'), verse(5, 'five'), verse(6, 'six'), verse(7, 'seven'), verse(8, 'eight')];
      const input = { now: new Date('2026-12-07T00:00:00Z'), prayerDays: days, verses: short, surahName: 'x', meaningOf };
      const free = planAyahOfDay({ ...input, sent: {} });
      const sent = { '2026-11-20': free[0].verseKey, '2026-12-01': free[1].verseKey };
      const kept = planAyahOfDay({ ...input, sent });
      expect(kept.map((p) => p.verseKey)).not.toContain(free[0].verseKey);
      expect(kept.map((p) => p.verseKey)).not.toContain(free[1].verseKey);
      const off = planAyahOfDay({ ...input, sent, options: { ...AYAH_OF_DAY_DEFAULTS, noRepeat: false } });
      expect(off.map((p) => p.verseKey)).toEqual(free.map((p) => p.verseKey));
      // Sent more than 30 days ago counts as not sent.
      const old = planAyahOfDay({ ...input, sent: { '2026-10-01': free[0].verseKey } });
      expect(old[0].verseKey).toBe(free[0].verseKey);
    });

    it('keeps the record of what was sent to the last 30 days and the days just planned', () => {
      const next = sentAfter({ '2026-10-01': '2:1', '2026-11-20': '2:3', '2026-12-20': '2:9' }, [{ date: '2026-12-08', verseKey: '2:5' }], '2026-12-07');
      expect(next).toEqual({ '2026-11-20': '2:3', '2026-12-08': '2:5' });
    });
  });
});
