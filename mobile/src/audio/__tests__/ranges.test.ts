import { AppState } from 'react-native';

import type { AyahAudio } from '../../api/types';
import { usePlayback } from '../../state/playback';
import { usePlayRange } from '../../state/playRange';
import type { AudioEngine } from '../engine';
import { rangeBounds, setEngine, usePlayer } from '../player';

jest.mock('../../haptics', () => ({ haptics: { warn: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const stub = (): AudioEngine => ({
  load: async () => undefined,
  play: () => undefined,
  pause: () => undefined,
  seekTo: async () => undefined,
  setRate: () => undefined,
  onStatus: () => () => undefined,
  release: () => undefined,
  showOnLockScreen: () => undefined,
  hideFromLockScreen: () => undefined,
});
const ayahs: AyahAudio[] = Array.from({ length: 20 }, (_, i) => ({ verseKey: `7:${i + 1}`, url: `u${i + 1}`, segments: [] }));

describe('rangeBounds', () => {
  it('keeps the three original kinds', () => {
    expect(rangeBounds('ayah', 3, 20)).toEqual({ first: 3, last: 3 });
    expect(rangeBounds('from', 3, 20)).toEqual({ first: 3, last: 19 });
    expect(rangeBounds('surah', 3, 20)).toEqual({ first: 0, last: 19 });
  });

  it('a page range is the page the caller worked out', () => {
    expect(rangeBounds('page', 3, 20, { pageRange: { first: 5, last: 9 } })).toEqual({ first: 5, last: 9 });
  });

  it('a custom range is swapped when reversed and clamped to the surah', () => {
    expect(rangeBounds('custom', 0, 20, { custom: { first: 9, last: 4 } })).toEqual({ first: 4, last: 9 });
    expect(rangeBounds('custom', 0, 20, { custom: { first: -2, last: 99 } })).toEqual({ first: 0, last: 19 });
  });

  it('to the end of a juz or hizb starts where the listener is and stops at the boundary', () => {
    expect(rangeBounds('juz', 3, 20, { stopAt: 11 })).toEqual({ first: 3, last: 11 });
    expect(rangeBounds('hizb', 3, 20, { stopAt: 99 })).toEqual({ first: 3, last: 19 });
    // A boundary behind the listener never plays backwards.
    expect(rangeBounds('juz', 8, 20, { stopAt: 2 })).toEqual({ first: 8, last: 8 });
    expect(rangeBounds('juz', 3, 20)).toEqual(rangeBounds('from', 3, 20));
  });

  it('without its bounds a page or custom range falls back to "from"', () => {
    expect(rangeBounds('page', 3, 20)).toEqual(rangeBounds('from', 3, 20));
    expect(rangeBounds('custom', 3, 20)).toEqual(rangeBounds('from', 3, 20));
  });
});

describe('playChapter with a custom range', () => {
  beforeEach(() => {
    jest.spyOn(AppState, 'addEventListener').mockImplementation(() => ({ remove: jest.fn() }));
    setEngine(stub(), stub());
  });

  it('plays only the chosen ayahs, starting at the first of them', async () => {
    await usePlayer.getState().playChapter(7, ayahs, undefined, { range: 'custom', bounds: { custom: { first: 2, last: 4 } } });
    expect(usePlayer.getState().range).toEqual({ first: 2, last: 4 });
    expect(usePlayer.getState().cursor?.index).toBe(2);
    expect(usePlayer.getState().verseKey).toBe('7:3');
  });

  it('a restart from an ayah inside a custom range keeps that ayah; one outside starts at the range', async () => {
    await usePlayer.getState().playChapter(7, ayahs, '7:4', { range: 'custom', bounds: { custom: { first: 2, last: 6 } } });
    expect(usePlayer.getState().cursor?.index).toBe(3);
    await usePlayer.getState().playChapter(7, ayahs, '7:10', { range: 'custom', bounds: { custom: { first: 2, last: 6 } } });
    expect(usePlayer.getState().cursor?.index).toBe(2);
  });

  it('setRange applies a page range around the current ayah without playing', async () => {
    await usePlayer.getState().playChapter(7, ayahs, '7:4');
    usePlayer.getState().setRange('page', { pageRange: { first: 3, last: 6 } });
    expect(usePlayer.getState().range).toEqual({ first: 3, last: 6 });
  });
});

describe('the play-range store', () => {
  it('forgets a custom range with the choice when another surah opens', () => {
    usePlayRange.getState().reset();
    usePlayRange.getState().enterChapter(7);
    usePlayRange.getState().setCustom({ first: 1, last: 3 });
    expect(usePlayRange.getState().custom).toEqual({ first: 1, last: 3 });
    usePlayRange.getState().enterChapter(5);
    expect(usePlayRange.getState().custom).toBeNull();
  });
});

describe('saved speed', () => {
  const load = async (rate: number) => {
    // The store merges a persisted state through its sanitiser on rehydrate.
    await usePlayback.persist.rehydrate();
    usePlayback.setState({ prefs: {} });
    const merge = usePlayback.persist.getOptions().merge!;
    const merged = merge({ prefs: { L: { repeatAyah: 1, repeatRange: 1, rate } } }, usePlayback.getState()) as ReturnType<typeof usePlayback.getState>;
    return merged.prefs.L.rate;
  };

  it('keeps every step from 0.5 to 2', async () => {
    for (const r of [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]) expect(await load(r)).toBe(r);
  });

  it('turns an invalid or off-step speed into 1', async () => {
    for (const r of [3, 0.6, 0, -1, NaN]) expect(await load(r)).toBe(1);
  });
});
