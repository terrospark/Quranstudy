import AsyncStorage from '@react-native-async-storage/async-storage';
import { cleanAudio, dropOldProgress, localDay, meaningShown, progressKey, translitShown, useAdhkar } from '../adhkar';

const INITIAL = useAdhkar.getInitialState();

async function rehydrateFrom(state: unknown, version = 1): Promise<void> {
  await AsyncStorage.setItem('jariya.adhkar', JSON.stringify({ state, version }));
  await useAdhkar.persist.rehydrate();
}

beforeEach(async () => {
  jest.useRealTimers();
  await AsyncStorage.clear();
  useAdhkar.setState(INITIAL, true);
});

afterEach(() => jest.useRealTimers());

describe('localDay and progressKey', () => {
  it('formats the device-local date', () => {
    expect(localDay(new Date(2026, 11, 5, 9, 0))).toBe('2026-12-05');
  });

  it('uses local time, not UTC, near midnight', () => {
    expect(localDay(new Date(2026, 11, 15, 23, 59, 59))).toBe('2026-12-15');
    expect(localDay(new Date(2026, 11, 16, 0, 0, 1))).toBe('2026-12-16');
    expect(localDay(new Date(2026, 0, 1, 0, 0, 0))).toBe('2026-01-01');
  });

  it('formats keys with and without a slot', () => {
    expect(progressKey('2026-12-15', 27, 'morning')).toBe('2026-12-15:27:morning');
    expect(progressKey('2026-12-15', 40, null)).toBe('2026-12-15:40');
  });
});

describe('useAdhkar', () => {
  it('starts with no transliteration choice and nothing else', () => {
    const s = useAdhkar.getState();
    expect(s.showTranslit).toBeNull();
    expect(s.showMeaning).toBeNull();
    expect(s.textSize).toBe('medium');
    expect(s.favourites).toEqual([]);
    expect(s.lastOpened).toBeNull();
    expect(s.progress).toEqual({});
  });

  it('counts taps per item', () => {
    const { tap } = useAdhkar.getState();
    tap('2026-12-15:27:morning', 5);
    tap('2026-12-15:27:morning', 5);
    tap('2026-12-15:27:morning', 6);
    expect(useAdhkar.getState().progress['2026-12-15:27:morning']).toEqual({ 5: 2, 6: 1 });
  });

  it('resetChapter clears only that key', () => {
    const { tap, resetChapter } = useAdhkar.getState();
    tap('2026-12-15:27:morning', 5);
    tap('2026-12-15:27:evening', 5);
    resetChapter('2026-12-15:27:morning');
    const p = useAdhkar.getState().progress;
    expect(p['2026-12-15:27:morning']).toBeUndefined();
    expect(p['2026-12-15:27:evening']).toEqual({ 5: 1 });
  });

  it('toggles favourites on then off', () => {
    const { toggleFavourite } = useAdhkar.getState();
    toggleFavourite(12);
    toggleFavourite(40);
    expect(useAdhkar.getState().favourites).toEqual([12, 40]);
    toggleFavourite(12);
    expect(useAdhkar.getState().favourites).toEqual([40]);
  });

  it('opened records the last chapter', () => {
    useAdhkar.getState().opened(40);
    expect(useAdhkar.getState().lastOpened).toBe(40);
  });

  it('setShowTranslit stores the choice', () => {
    useAdhkar.getState().setShowTranslit(false);
    expect(useAdhkar.getState().showTranslit).toBe(false);
  });

  it('key is fixed for the session', () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 15, 23, 59, 0), doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval', 'queueMicrotask'] });
    const key = progressKey(localDay(new Date()), 27, 'evening'); // computed once on mount
    useAdhkar.getState().tap(key, 1);
    jest.setSystemTime(new Date(2026, 11, 16, 0, 1, 0));
    expect(localDay(new Date())).toBe('2026-12-16');
    useAdhkar.getState().tap(key, 1);
    expect(useAdhkar.getState().progress).toEqual({ '2026-12-15:27:evening': { 1: 2 } });
  });

  it('tap recovers from a non-numeric stored count', () => {
    useAdhkar.setState({ progress: { k: { 1: Number.NaN as number } } });
    useAdhkar.getState().tap('k', 1);
    expect(useAdhkar.getState().progress.k).toEqual({ 1: 1 });
  });
});

describe('dropOldProgress', () => {
  it('keeps keys of today and yesterday (the night before Fajr counts for yesterday), drops older ones', () => {
    const progress = {
      '2026-12-13:28': { 1: 1 },
      '2026-12-14:27:evening': { 1: 3 },
      '2026-12-15:27:morning': { 1: 2 },
      '2026-12-15:40': { 9: 1 },
      '2026-12-150:1': { 1: 1 },
      '2026-12-140:1': { 1: 1 },
    };
    expect(dropOldProgress(progress, '2026-12-15')).toEqual({
      '2026-12-14:27:evening': { 1: 3 },
      '2026-12-15:27:morning': { 1: 2 },
      '2026-12-15:40': { 9: 1 },
    });
  });

  it('finds yesterday across a month and a year', () => {
    const progress = { '2026-12-31:28': { 1: 1 }, '2026-12-30:28': { 1: 1 } };
    expect(dropOldProgress(progress, '2027-01-01')).toEqual({ '2026-12-31:28': { 1: 1 } });
  });
});

describe('rehydrate', () => {
  it('drops progress older than yesterday but keeps favourites, lastOpened and showTranslit', async () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 15, 8, 0, 0), doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval', 'queueMicrotask'] });
    await rehydrateFrom({
      favourites: [3, 9],
      lastOpened: 27,
      showTranslit: false,
      progress: { '2026-12-13:27:evening': { 1: 1 }, '2026-12-14:27:evening': { 1: 3 }, '2026-12-15:27:morning': { 1: 2 } },
    });
    const s = useAdhkar.getState();
    expect(s.progress).toEqual({ '2026-12-14:27:evening': { 1: 3 }, '2026-12-15:27:morning': { 1: 2 } });
    expect(s.favourites).toEqual([3, 9]);
    expect(s.lastOpened).toBe(27);
    expect(s.showTranslit).toBe(false);
  });

  it('persists to AsyncStorage under jariya.adhkar', async () => {
    useAdhkar.getState().toggleFavourite(7);
    await new Promise<void>((r) => setTimeout(r, 0));
    const raw = JSON.parse((await AsyncStorage.getItem('jariya.adhkar')) as string);
    expect(raw.version).toBe(2);
    expect(raw.state.favourites).toEqual([7]);
  });

  it('never leaks a corrupted tap count', async () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 15, 8, 0, 0), doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval', 'queueMicrotask'] });
    const k = '2026-12-15:27:morning';
    await rehydrateFrom({
      progress: { [k]: { 1: 'abc', 2: null, 3: -4, 4: 2.7, 5: 3, 6: 1e999, 7: {} } },
    });
    const taps = useAdhkar.getState().progress[k]!;
    for (const v of Object.values(taps)) {
      expect(Number.isInteger(v) && v >= 0).toBe(true);
    }
    expect(taps[3]).toBe(0);
    expect(taps[4]).toBe(2);
    expect(taps[5]).toBe(3);
  });

  it('survives wholly corrupted shapes', async () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 15, 8, 0, 0), doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval', 'queueMicrotask'] });
    await rehydrateFrom({
      favourites: 'x',
      lastOpened: 'y',
      showTranslit: 'nope',
      showMeaning: 'nope',
      progress: { '2026-12-15:27': 'bad', '2026-12-15:28': [1, 2] },
    });
    const s = useAdhkar.getState();
    expect(s.favourites).toEqual([]);
    expect(s.lastOpened).toBeNull();
    expect(s.showTranslit).toBeNull();
    expect(s.showMeaning).toBeNull();
    expect(s.progress).toEqual({});
  });

  it('keeps the favourites, last chapter and progress of a version 0 blob', async () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 15, 8, 0, 0), doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval', 'queueMicrotask'] });
    await rehydrateFrom({ favourites: [3, 9], lastOpened: 27, progress: { '2026-12-15:27:morning': { 1: 2 } } }, 0);
    const s = useAdhkar.getState();
    expect(s.favourites).toEqual([3, 9]);
    expect(s.lastOpened).toBe(27);
    expect(s.progress).toEqual({ '2026-12-15:27:morning': { 1: 2 } });
  });

  it('reads a version 1 "on" as never chosen (it was the default then), but keeps a version 1 "off"', async () => {
    await rehydrateFrom({ favourites: [4], showTranslit: true }, 1);
    expect(useAdhkar.getState().showTranslit).toBeNull();
    expect(useAdhkar.getState().favourites).toEqual([4]);
    useAdhkar.setState(INITIAL, true);
    await rehydrateFrom({ showTranslit: false }, 1);
    expect(useAdhkar.getState().showTranslit).toBe(false);
  });

  it('keeps an explicit choice of version 2, on or off', async () => {
    await rehydrateFrom({ showTranslit: true }, 2);
    expect(useAdhkar.getState().showTranslit).toBe(true);
    await rehydrateFrom({ showTranslit: false }, 2);
    expect(useAdhkar.getState().showTranslit).toBe(false);
  });

  it('keeps what was done before storage was read when storage holds nothing for it', async () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 15, 8, 0, 0), doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval', 'queueMicrotask'] });
    useAdhkar.setState({ lastOpened: 40, progress: { '2026-12-15:40': { 9: 1 } } });
    await rehydrateFrom({ favourites: [3], progress: { '2026-12-15:27:morning': { 1: 2 } } });
    const s = useAdhkar.getState();
    expect(s.lastOpened).toBe(40);
    expect(s.favourites).toEqual([3]);
    expect(s.progress).toEqual({ '2026-12-15:40': { 9: 1 }, '2026-12-15:27:morning': { 1: 2 } });
  });

  it('lets stored values win where storage holds them', async () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 15, 8, 0, 0), doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval', 'queueMicrotask'] });
    useAdhkar.setState({ lastOpened: 40, progress: { '2026-12-15:27:morning': { 1: 1 } } });
    await rehydrateFrom({ lastOpened: 27, progress: { '2026-12-15:27:morning': { 1: 2 } } });
    expect(useAdhkar.getState().lastOpened).toBe(27);
    expect(useAdhkar.getState().progress).toEqual({ '2026-12-15:27:morning': { 1: 2 } });
  });
});

describe('translitShown', () => {
  it('is off in the Arabic interface and on in any other while the Learner has never chosen', () => {
    expect(translitShown(null, 'ar')).toBe(false);
    expect(translitShown(null, 'en')).toBe(true);
    expect(translitShown(null, 'ur')).toBe(true);
  });

  it('follows an explicit choice in every interface', () => {
    expect(translitShown(true, 'ar')).toBe(true);
    expect(translitShown(false, 'en')).toBe(false);
  });
});

describe('meaningShown', () => {
  it('is off in the Arabic interface until the Learner chooses, and always on in any other', () => {
    expect(meaningShown(null, 'ar')).toBe(false);
    expect(meaningShown(true, 'ar')).toBe(true);
    expect(meaningShown(false, 'ar')).toBe(false);
    for (const code of ['en', 'ha', 'ur'] as const) {
      expect(meaningShown(null, code)).toBe(true);
      expect(meaningShown(false, code)).toBe(true);
    }
  });

  it('is remembered across a restart, and a bad stored value is ignored', async () => {
    await rehydrateFrom({ showMeaning: true }, 2);
    expect(useAdhkar.getState().showMeaning).toBe(true);
    await rehydrateFrom({ showMeaning: 'maybe' }, 2);
    expect(useAdhkar.getState().showMeaning).toBe(true); // keeps what is in memory
  });
});

describe('the text size', () => {
  it('is set, kept across a restart, and falls back to what is in memory when storage holds nonsense', async () => {
    useAdhkar.getState().setTextSize('large');
    expect(useAdhkar.getState().textSize).toBe('large');
    await rehydrateFrom({ textSize: 'small' }, 2);
    expect(useAdhkar.getState().textSize).toBe('small');
    await rehydrateFrom({ textSize: 'enormous' }, 2);
    expect(useAdhkar.getState().textSize).toBe('small');
    await rehydrateFrom({ textSize: 40 }, 2);
    expect(useAdhkar.getState().textSize).toBe('small');
  });

  it('is the middle size for a blob from before it existed', async () => {
    await rehydrateFrom({ favourites: [3] }, 2);
    expect(useAdhkar.getState().textSize).toBe('medium');
  });

  it('refuses a size that is not one', () => {
    useAdhkar.getState().setTextSize('huge' as never);
    expect(useAdhkar.getState().textSize).toBe('medium');
  });
});

describe('the recordings list', () => {
  const audio = { baseUrl: 'https://audio.example.org/hisn', ids: [1, 2, 75] };

  it('keeps an https folder and whole positive ids, once each', () => {
    expect(cleanAudio({ baseUrl: 'https://audio.example.org/hisn/', ids: [1, 2, 2, 0, -3, 1.5, '4', 75] })).toEqual(audio);
  });

  it('refuses anything else', () => {
    expect(cleanAudio(null)).toBeNull();
    expect(cleanAudio({ baseUrl: 'http://audio.example.org/hisn', ids: [1] })).toBeNull();
    expect(cleanAudio({ baseUrl: 'javascript:alert(1)', ids: [1] })).toBeNull();
    expect(cleanAudio({ baseUrl: 'https://audio.example.org/a b', ids: [1] })).toBeNull();
    expect(cleanAudio({ baseUrl: 'https://audio.example.org/hisn', ids: [] })).toBeNull();
    expect(cleanAudio({ baseUrl: 'https://audio.example.org/hisn', ids: 'all' })).toBeNull();
  });

  it('is kept on the phone with when it was asked for', async () => {
    useAdhkar.getState().setAudio(audio, 1000);
    await new Promise((r) => setTimeout(r, 0));
    const saved = JSON.parse((await AsyncStorage.getItem('jariya.adhkar'))!) as { state: unknown; version: number };
    useAdhkar.setState(INITIAL, true);
    await rehydrateFrom(saved.state, saved.version);
    expect(useAdhkar.getState()).toMatchObject({ audio, audioCheckedAt: 1000 });
  });

  it('drops a bad list from storage, and is unknown in storage written before audio', async () => {
    await rehydrateFrom({ audio: { baseUrl: 'ftp://x', ids: [1] }, audioCheckedAt: 'soon' }, 2);
    expect(useAdhkar.getState()).toMatchObject({ audio: null, audioCheckedAt: 0 });
    await rehydrateFrom({ favourites: [4] }, 2);
    expect(useAdhkar.getState()).toMatchObject({ audio: null, audioCheckedAt: 0 });
  });
});

describe('untap and restoreChapter', () => {
  const KEY = '2026-12-15:27:morning';

  it('takes one count back, and stops at none', () => {
    const { tap, untap } = useAdhkar.getState();
    tap(KEY, 5);
    tap(KEY, 5);
    untap(KEY, 5);
    expect(useAdhkar.getState().progress[KEY]).toEqual({ 5: 1 });
    untap(KEY, 5);
    untap(KEY, 5);
    expect(useAdhkar.getState().progress[KEY]).toEqual({ 5: 0 });
  });

  it('leaves an untouched dhikr or chapter alone', () => {
    const before = useAdhkar.getState().progress;
    useAdhkar.getState().untap(KEY, 9);
    expect(useAdhkar.getState().progress).toBe(before);
  });

  it('touches only the one dhikr', () => {
    const { tap, untap } = useAdhkar.getState();
    tap(KEY, 5);
    tap(KEY, 6);
    untap(KEY, 6);
    expect(useAdhkar.getState().progress[KEY]).toEqual({ 5: 1, 6: 0 });
  });

  it('puts a chapter back as it was before it was started again', () => {
    const { tap, resetChapter, restoreChapter } = useAdhkar.getState();
    tap(KEY, 5);
    tap(KEY, 5);
    tap(KEY, 6);
    const snapshot = { ...useAdhkar.getState().progress[KEY]! };
    resetChapter(KEY);
    expect(useAdhkar.getState().progress[KEY]).toBeUndefined();
    restoreChapter(KEY, snapshot);
    expect(useAdhkar.getState().progress[KEY]).toEqual({ 5: 2, 6: 1 });
  });

  it('keeps what a restore finds clean', () => {
    useAdhkar.getState().restoreChapter(KEY, { 5: -2, 6: 3 });
    expect(useAdhkar.getState().progress[KEY]).toEqual({ 5: 0, 6: 3 });
  });
});
