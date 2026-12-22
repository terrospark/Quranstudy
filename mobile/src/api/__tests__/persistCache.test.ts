import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient } from '@tanstack/react-query';
import { persistQueryClientRestore, persistQueryClientSave } from '@tanstack/react-query-persist-client';
import { AUDIO_LISTS_MAX_CHARS, AYAHS_MAX, AYAHS_MAX_CHARS, keepRecentAyahs, dropOldAnswers, dropPastDays, keepSavedAnswers, forgetSavedCache, portionForNewDay, isSaved, keepRecentAudioLists, persistOptions, STORAGE_KEY } from '../persistCache';
import type { DailyPortionState } from '../types';
import { refKey } from '../../audio/downloads/manifest';
import { useDownloads } from '../../audio/downloads/store';

// jest.setup.ts swaps the persister for a no-op; this file checks the real one.
jest.unmock('@tanstack/query-async-storage-persister');

const portion = (date: string, timezone: string | null = null) =>
  ({ settings: timezone ? { timezone } : null, today: { date, amountDone: 3, completed: false } }) as unknown as DailyPortionState;

/** The persister writes at most once a second. */
const flush = () => new Promise((r) => setTimeout(r, 1100));

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('isSaved', () => {
  it('saves the journey and the teacher feed, not a teaching session', () => {
    expect(isSaved(['teacher', 'journey', 'L1'])).toBe(true);
    expect(isSaved(['teacher', 'feed', 'L1'])).toBe(true);
    expect(isSaved(['teacher', 'session', 'L1', 'auto'])).toBe(false);
  });

  it('keeps what the tabs show at launch', () => {
    for (const key of [['me'], ['chapters'], ['juzs'], ['daily-portion', 'L1'], ['reading-stats', 'L1'], ['hifz', 'L1'], ['hifz-summary', 'L1'], ['verse-range', 67, 2, 3, 20], ['roots', 'day', 2, '2026-12-06']]) {
      expect(isSaved(key)).toBe(true);
    }
  });

  it('leaves out Quran pages, audio, search and the root catalogue', () => {
    for (const key of [['verses', 1, 20], ['recitation', 7, 1], ['quran-search', 'x'], ['roots', 'list'], [{ any: 1 }]]) {
      expect(isSaved(key)).toBe(false);
    }
  });
});

describe('the saved cache', () => {
  it('brings back saved answers on the next launch, and only those', async () => {
    const before = new QueryClient();
    before.setQueryData(['me'], { learners: [{ id: 'L1' }] });
    before.setQueryData(['verses', 1, 20], [{ key: '1:1' }]);
    await persistQueryClientSave({ ...persistOptions, queryClient: before });
    await flush();

    const after = new QueryClient();
    await persistQueryClientRestore({ ...persistOptions, queryClient: after });
    expect(after.getQueryData(['me'])).toEqual({ learners: [{ id: 'L1' }] });
    expect(after.getQueryData(['verses', 1, 20])).toBeUndefined();
  });

  it('is gone after sign-out', async () => {
    const before = new QueryClient();
    before.setQueryData(['me'], { learners: [] });
    await persistQueryClientSave({ ...persistOptions, queryClient: before });
    await flush();
    expect(await AsyncStorage.getItem(STORAGE_KEY)).not.toBeNull();

    await forgetSavedCache();
    expect(await AsyncStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});

describe('dropPastDays', () => {
  const now = new Date('2026-12-06T12:00:00Z');
  const saved = (over: Record<string, unknown>) =>
    ({
      settings: { unit: 'ayahs', amount: 3, reminderTime: null, timezone: 'UTC' },
      today: { date: '2026-12-05', amountDone: 2, completed: false },
      streak: { current: 4, longest: 9, graceAvailable: true, graceUsedOn: null },
      portion: { from: '2:284', to: '2:286', keys: ['2:284', '2:285', '2:286'], total: 3, done: ['2:284', '2:285'], remaining: 1 },
      portionError: null,
      ...over,
    }) as unknown as DailyPortionState;

  it("leaves today's saved Daily Portion alone", () => {
    const qc = new QueryClient();
    const today = saved({ today: { date: '2026-12-06', amountDone: 2, completed: false } });
    qc.setQueryData(['daily-portion', 'L1'], today);
    qc.setQueryData(['daily-portion-history', 'L1', 7], [{ date: '2026-12-05', amount: 1 }]);
    dropPastDays(qc, now);
    expect(qc.getQueryData(['daily-portion', 'L1'])).toBe(today);
    expect(qc.getQueryData(['daily-portion-history', 'L1', 7])).toBeDefined();
  });

  it('carries an unfinished portion into the new day with no ayah ticked', () => {
    const qc = new QueryClient();
    qc.setQueryData(['daily-portion', 'L1'], saved({}), { updatedAt: 1000 });
    dropPastDays(qc, now);
    const next = qc.getQueryData<DailyPortionState>(['daily-portion', 'L1']);
    expect(next?.today).toEqual({ date: '2026-12-06', amountDone: 0, completed: false, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false });
    expect(next?.portion).toEqual({ from: '2:284', to: '2:286', keys: ['2:284', '2:285', '2:286'], total: 3, done: [], remaining: 3 });
    // Still as old as the save, so it is refetched at once.
    expect(qc.getQueryState(['daily-portion', 'L1'])?.dataUpdatedAt).toBe(1000);
  });

  it('moves a finished ayah portion on, across the end of a surah', () => {
    const qc = new QueryClient();
    qc.setQueryData(['daily-portion', 'L1'], saved({ today: { date: '2026-12-05', amountDone: 3, completed: true } }));
    dropPastDays(qc, now);
    expect(qc.getQueryData<DailyPortionState>(['daily-portion', 'L1'])?.portion).toEqual({
      from: '3:1', to: '3:3', keys: ['3:1', '3:2', '3:3'], total: 3, done: [], remaining: 3,
    });
  });

  it('wraps from the last ayah of the Quran to the first', () => {
    const state = saved({
      today: { date: '2026-12-05', amountDone: 3, completed: true },
      portion: { from: '114:4', to: '114:6', keys: ['114:4', '114:5', '114:6'], total: 3, done: [], remaining: 0 },
    });
    expect(portionForNewDay(state, '2026-12-06')?.portion?.keys).toEqual(['1:1', '1:2', '1:3']);
  });

  it('keeps a finished portion counted in pages as the goal alone: the next pages are not known here', () => {
    const qc = new QueryClient();
    qc.setQueryData(['daily-portion', 'L1'], saved({
      settings: { unit: 'pages', amount: 1, reminderTime: null, timezone: 'UTC' },
      today: { date: '2026-12-05', amountDone: 1, completed: true },
    }), { updatedAt: 1000 });
    dropPastDays(qc, now);
    const next = qc.getQueryData<DailyPortionState>(['daily-portion', 'L1']);
    expect(next?.today).toEqual({ date: '2026-12-06', amountDone: 0, completed: false, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false });
    expect(next?.settings).toMatchObject({ unit: 'pages', amount: 1, reminderTime: null, timezone: 'UTC' });
    expect(next?.portion).toBeNull();
    expect(next?.streak.current).toBe(4);
    // Still stale, so the server's pages replace it at once.
    expect(qc.getQueryState(['daily-portion', 'L1'])?.dataUpdatedAt).toBe(1000);
  });

  describe('with a memorize way', () => {
    const either = {
      settings: { unit: 'ayahs', amount: 3, ways: 'either', memorizeUnit: 'ayahs', memorizeAmount: 2, reminderTime: null, timezone: 'UTC' },
      portion: { from: '2:284', to: '2:286', keys: ['2:284', '2:285', '2:286'], total: 3, done: ['2:284'], remaining: 2 },
      memorize: { from: '78:1', to: '78:2', keys: ['78:1', '78:2'], total: 2, done: ['78:1', '78:2'], remaining: 0 },
      today: { date: '2026-12-05', amountDone: 1, completed: true, completedBy: 'memorize', memorizeDone: 2, adhkarMorning: false, adhkarEvening: false },
    };

    it('moves the finished memorize slice on and carries the unfinished read slice, each on its own', () => {
      const next = portionForNewDay(saved(either), '2026-12-06');
      expect(next.today).toEqual({ date: '2026-12-06', amountDone: 0, completed: false, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false });
      expect(next.portion).toEqual({ from: '2:284', to: '2:286', keys: ['2:284', '2:285', '2:286'], total: 3, done: [], remaining: 3 });
      expect(next.memorize).toEqual({ from: '78:3', to: '78:4', keys: ['78:3', '78:4'], total: 2, done: [], remaining: 2 });
    });

    it('moves the finished read slice on when reading completed the day, and carries the memorize slice', () => {
      const next = portionForNewDay(
        saved({
          ...either,
          portion: { ...either.portion, done: either.portion.keys, remaining: 0 },
          memorize: { ...either.memorize, done: ['78:1'], remaining: 1 },
          today: { date: '2026-12-05', amountDone: 3, completed: true, completedBy: 'read', memorizeDone: 1, adhkarMorning: false, adhkarEvening: false },
        }),
        '2026-12-06',
      );
      expect(next.portion?.keys).toEqual(['3:1', '3:2', '3:3']);
      expect(next.memorize).toEqual({ from: '78:1', to: '78:2', keys: ['78:1', '78:2'], total: 2, done: [], remaining: 2 });
    });

    it('drops a finished memorize slice counted in pages: its next pages are not known here', () => {
      const next = portionForNewDay(
        saved({ ...either, settings: { ...either.settings, memorizeUnit: 'pages' } }),
        '2026-12-06',
      );
      expect(next.memorize).toBeNull();
    });

    it('keeps a read-only Learner without a memorize slice', () => {
      expect(portionForNewDay(saved({}), '2026-12-06').memorize).toBeNull();
    });
  });

  it("reads the day in the learner's time zone", () => {
    const qc = new QueryClient();
    // 12:00 UTC is already the 7th in Auckland.
    qc.setQueryData(['daily-portion', 'L1'], saved({
      settings: { unit: 'ayahs', amount: 3, reminderTime: null, timezone: 'Pacific/Auckland' },
      today: { date: '2026-12-06', amountDone: 2, completed: false },
    }));
    dropPastDays(qc, now);
    expect(qc.getQueryData<DailyPortionState>(['daily-portion', 'L1'])?.today).toEqual({ date: '2026-12-07', amountDone: 0, completed: false, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false });
  });
});

describe('recitation lists', () => {
  const ayah = (key: string) => ({ verseKey: key, url: `https://audio.example/${key}.mp3`, segments: [] });

  it('come back on the next launch, so Play does not wait for the list again', async () => {
    const before = new QueryClient();
    before.setQueryData(['recitation', 7, 2], [ayah('2:1')]);
    before.setQueryData(['recitation', 'alquranCloud', 'ar.x', 2], [ayah('2:1')]);
    before.setQueryData(['chapter-recitation', 97, 2], [ayah('2:1')]);
    before.setQueryData(['reciters', 'catalog-v8'], [{ id: 7, name: 'Mishari Rashid al-Afasy' }]);
    // A list with nothing in it is asked for again instead.
    before.setQueryData(['recitation', 7, 3], []);
    await persistQueryClientSave({ ...persistOptions, queryClient: before });
    await flush();

    const after = new QueryClient();
    await persistQueryClientRestore({ ...persistOptions, queryClient: after });
    expect(after.getQueryData(['recitation', 7, 2])).toEqual([ayah('2:1')]);
    expect(after.getQueryData(['recitation', 'alquranCloud', 'ar.x', 2])).toEqual([ayah('2:1')]);
    expect(after.getQueryData(['chapter-recitation', 97, 2])).toEqual([ayah('2:1')]);
    expect(after.getQueryData(['reciters', 'catalog-v8'])).toEqual([{ id: 7, name: 'Mishari Rashid al-Afasy' }]);
    expect(after.getQueryData(['recitation', 7, 3])).toBeUndefined();
  });

  it('leave out a downloaded surah, whose list is read from the phone and dated there', async () => {
    const ref = { source: 'qf' as const, id: 7, kind: 'ayah' as const };
    useDownloads.setState({
      manifests: {
        [refKey(ref)]: {
          ref,
          surahs: { 2: { chapter: 2, list: [ayah('2:1')], files: [ayah('2:1').url], bytes: 1, syncedAt: Date.now() } },
        },
      },
    });
    const before = new QueryClient();
    before.setQueryData(['recitation', 7, 2], [ayah('2:1')]);
    before.setQueryData(['recitation', 7, 3], [ayah('3:1')]);
    await persistQueryClientSave({ ...persistOptions, queryClient: before });
    await flush();
    useDownloads.setState({ manifests: {} });

    const after = new QueryClient();
    await persistQueryClientRestore({ ...persistOptions, queryClient: after });
    expect(after.getQueryData(['recitation', 7, 2])).toBeUndefined();
    expect(after.getQueryData(['recitation', 7, 3])).toEqual([ayah('3:1')]);
  });

  describe('keepRecentAudioLists', () => {
    const now = Date.parse('2026-12-07T12:00:00Z');
    const saved = (queryKey: unknown[], data: unknown, ageMs: number) => ({
      queryKey,
      queryHash: JSON.stringify(queryKey),
      state: { data, dataUpdatedAt: now - ageMs, status: 'success' },
    });
    const client = (queries: ReturnType<typeof saved>[]) =>
      ({ timestamp: now, buster: 'b', clientState: { mutations: [], queries } }) as unknown as Parameters<typeof keepRecentAudioLists>[0];
    const keys = (c: ReturnType<typeof keepRecentAudioLists>) => c.clientState.queries.map((q) => q.queryKey);
    const HOUR = 60 * 60 * 1000;

    it('keeps the few most recent lists and everything that is not a list', () => {
      const lists = Array.from({ length: 8 }, (_, i) => saved(['recitation', 7, i + 1], [ayah(`${i + 1}:1`)], i * HOUR));
      const kept = keys(keepRecentAudioLists(client([saved(['me'], { id: 1 }, 0), ...lists, saved(['reciters', 'catalog-v8'], [{ id: 7 }], 99 * HOUR)]), now));
      expect(kept).toEqual([['me'], ['recitation', 7, 1], ['recitation', 7, 2], ['recitation', 7, 3], ['recitation', 7, 4], ['reciters', 'catalog-v8']]);
    });

    it('leaves out a list too large for what is kept on the phone, and keeps smaller ones', () => {
      const huge = [{ ...ayah('2:1'), url: 'x'.repeat(AUDIO_LISTS_MAX_CHARS) }];
      const kept = keys(keepRecentAudioLists(client([saved(['recitation', 7, 2], huge, 0), saved(['chapter-recitation', 97, 3], [ayah('3:1')], HOUR)]), now));
      expect(kept).toEqual([['chapter-recitation', 97, 3]]);
    });

    it('lets go of a list older than a week', () => {
      const kept = keys(keepRecentAudioLists(client([saved(['recitation', 7, 2], [ayah('2:1')], 8 * 24 * HOUR), saved(['recitation', 7, 3], [ayah('3:1')], 6 * 24 * HOUR)]), now));
      expect(kept).toEqual([['recitation', 7, 3]]);
    });

    it('does not change the client it is given', () => {
      const lists = Array.from({ length: 8 }, (_, i) => saved(['recitation', 7, i + 1], [ayah(`${i + 1}:1`)], i * HOUR));
      const given = client(lists);
      keepRecentAudioLists(given, now);
      expect(given.clientState.queries).toHaveLength(8);
    });
  });
});

describe('keepRecentAyahs', () => {
  const now = Date.parse('2026-12-22T12:00:00Z');
  const HOUR = 60 * 60 * 1000;
  const saved = (queryKey: unknown[], data: unknown, ageMs: number) => ({
    queryKey,
    queryHash: JSON.stringify(queryKey),
    state: { data, dataUpdatedAt: now - ageMs, status: 'success' },
  });
  const kept = (queries: ReturnType<typeof saved>[]) =>
    keepRecentAyahs({ timestamp: now, buster: 'b', clientState: { mutations: [], queries } } as unknown as Parameters<typeof keepRecentAyahs>[0], now)
      .clientState.queries.map((q) => q.queryKey);

  it('keeps the most recent ayat of the lessons and everything that is not one', () => {
    const ayat = Array.from({ length: AYAHS_MAX + 5 }, (_, i) => saved(['verse-by-key', `2:${i + 1}`, 20], { verseKey: `2:${i + 1}` }, i * HOUR));
    const keys = kept([saved(['me'], {}, 0), ...ayat, saved(['recitation', 7, 1], [], 99 * HOUR)]);
    expect(keys).toHaveLength(AYAHS_MAX + 2);
    expect(keys).toContainEqual(['verse-by-key', '2:1', 20]);
    expect(keys).not.toContainEqual(['verse-by-key', `2:${AYAHS_MAX + 1}`, 20]);
  });

  it('lets go of one older than a week, and of more text than the phone should read at launch', () => {
    const long = saved(['verse-by-key', '2:282', 20], 'x'.repeat(AYAHS_MAX_CHARS), 0);
    expect(kept([long, saved(['verse-by-key', '1:1', 20], {}, HOUR), saved(['verse-by-key', '1:2', 20], {}, 8 * 24 * HOUR)])).toEqual([['verse-by-key', '1:1', 20]]);
  });

  it('comes back on the next launch, so a lesson opened before still shows its Quran offline', async () => {
    const before = new QueryClient();
    before.setQueryData(['verse-by-key', '112:1', 20], { verseKey: '112:1' });
    await persistQueryClientSave({ ...persistOptions, queryClient: before });
    await flush();
    const after = new QueryClient();
    await persistQueryClientRestore({ ...persistOptions, queryClient: after });
    expect(after.getQueryData(['verse-by-key', '112:1', 20])).toEqual({ verseKey: '112:1' });
  });
});

describe('dropOldAnswers', () => {
  const now = Date.parse('2026-12-18T12:00:00Z');
  const DAY = 24 * 60 * 60 * 1000;
  const saved = (queryKey: unknown[], ageMs: number) => ({
    queryKey,
    queryHash: JSON.stringify(queryKey),
    state: { data: [], dataUpdatedAt: now - ageMs, status: 'success' },
  });
  const client = (queries: ReturnType<typeof saved>[]) =>
    ({ timestamp: now, buster: 'b', clientState: { mutations: [], queries } }) as unknown as Parameters<typeof dropOldAnswers>[0];

  it('drops an answer fetched more than a week ago, however recent the save', () => {
    const kept = dropOldAnswers(client([saved(['verse-range', 94, 5, 6, 20], 8 * DAY), saved(['verse-range', 93, 3, 5, 20], 6 * DAY), saved(['reflection', '2026-12-01'], 17 * DAY)]), now);
    expect(kept.clientState.queries.map((q) => q.queryKey)).toEqual([['verse-range', 93, 3, 5, 20]]);
  });

  it('keeps the Daily Portion, which holds references only and is dated old on purpose', () => {
    const kept = dropOldAnswers(client([saved(['daily-portion', 'L1'], 30 * DAY)]), now);
    expect(kept.clientState.queries).toHaveLength(1);
  });

  it('is applied when the saved cache is read back', async () => {
    const old = saved(['verse-range', 94, 5, 6, 20], 30 * DAY);
    const fresh = saved(['verse-range', 93, 3, 5, 20], DAY);
    const realNow = Date.now();
    old.state.dataUpdatedAt = realNow - 30 * DAY;
    fresh.state.dataUpdatedAt = realNow - DAY;
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ timestamp: realNow, buster: persistOptions.buster, clientState: { mutations: [], queries: [old, fresh] } }));
    const qc = new QueryClient();
    await persistQueryClientRestore({ queryClient: qc, ...persistOptions });
    expect(qc.getQueryData(['verse-range', 94, 5, 6, 20])).toBeUndefined();
    expect(qc.getQueryData(['verse-range', 93, 3, 5, 20])).toEqual([]);
    // Its answers' clean-up timers would hold the test run open.
    qc.clear();
  });

  it('does not save an answer worked out on the phone that the server has not answered yet', async () => {
    const qc = new QueryClient();
    qc.setQueryData(['reflection', '2026-12-18'], { from: '94:5', to: '94:6' }, { updatedAt: 0 });
    qc.setQueryData(['reflection', '2026-12-17'], { from: '93:3', to: '93:5' });
    await persistQueryClientSave({ queryClient: qc, ...persistOptions });
    await flush();
    const written = JSON.parse((await AsyncStorage.getItem(STORAGE_KEY)) ?? '{}');
    expect(written.clientState.queries.map((q: { queryKey: unknown[] }) => q.queryKey)).toEqual([['reflection', '2026-12-17']]);
    // Its answers' clean-up timers would hold the test run open.
    qc.clear();
  });
});

describe('keepSavedAnswers', () => {
  afterEach(() => jest.useRealTimers());

  it('keeps a saved answer in memory after its screen has gone, and lets others go', async () => {
    jest.useFakeTimers();
    const qc = new QueryClient();
    keepSavedAnswers(qc);
    await qc.prefetchQuery({ queryKey: ['quran-lessons'], queryFn: () => ['a'] });
    await qc.prefetchQuery({ queryKey: ['roots', 'day', '2026-01-01'], queryFn: () => 'r' });
    await qc.prefetchQuery({ queryKey: ['verses', 2], queryFn: () => ['v'] });
    jest.advanceTimersByTime(6 * 60 * 1000);
    expect(qc.getQueryData(['quran-lessons'])).toEqual(['a']);
    expect(qc.getQueryData(['roots', 'day', '2026-01-01'])).toBe('r');
    expect(qc.getQueryData(['verses', 2])).toBeUndefined();
    qc.clear();
  });
});
