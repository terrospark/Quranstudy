import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient } from '@tanstack/react-query';
import { persistQueryClientRestore, persistQueryClientSave } from '@tanstack/react-query-persist-client';
import { AUDIO_LISTS_MAX_CHARS, dropPastDays, forgetSavedCache, isSaved, keepRecentAudioLists, persistOptions, STORAGE_KEY } from '../persistCache';
import type { DailyPortionState } from '../types';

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

  it("drops a saved Daily Portion from an earlier day and keeps today's", () => {
    const qc = new QueryClient();
    qc.setQueryData(['daily-portion', 'old'], portion('2026-12-05', 'UTC'));
    qc.setQueryData(['daily-portion', 'today'], portion('2026-12-06', 'UTC'));
    qc.setQueryData(['daily-portion-history', 'old', 7], [{ date: '2026-12-05', amount: 1 }]);
    dropPastDays(qc, now);
    expect(qc.getQueryData(['daily-portion', 'old'])).toBeUndefined();
    expect(qc.getQueryData(['daily-portion', 'today'])).toBeDefined();
    expect(qc.getQueryData(['daily-portion-history', 'old', 7])).toBeDefined();
  });

  it("reads the day in the learner's time zone", () => {
    const qc = new QueryClient();
    // 12:00 UTC is already the 7th in Auckland.
    qc.setQueryData(['daily-portion', 'L1'], portion('2026-12-06', 'Pacific/Auckland'));
    dropPastDays(qc, now);
    expect(qc.getQueryData(['daily-portion', 'L1'])).toBeUndefined();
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
