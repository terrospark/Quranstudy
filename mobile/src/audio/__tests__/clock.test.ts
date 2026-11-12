import { AppState } from 'react-native';

import type { AyahAudio } from '../../api/types';
import { formatClock, publishClock, resetClock, useAudioClock } from '../clock';
import type { AudioEngine, EngineStatus } from '../engine';
import { setEngine, usePlayer } from '../player';

jest.mock('../../haptics', () => ({ haptics: { warn: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('formatClock', () => {
  it('gives m:ss', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(75_000)).toBe('1:15');
    expect(formatClock(9_400)).toBe('0:09');
    expect(formatClock(3_600_000)).toBe('60:00');
  });

  it('gives 0:00 for anything that is not a time', () => {
    expect(formatClock(NaN)).toBe('0:00');
    expect(formatClock(-5)).toBe('0:00');
    expect(formatClock(Infinity)).toBe('0:00');
  });
});

describe('the clock store', () => {
  beforeEach(() => resetClock());

  it('takes the first reading at once and then at most one every 500 ms', () => {
    publishClock(1000, 30_000, 10_000);
    expect(useAudioClock.getState()).toEqual({ positionMs: 1000, durationMs: 30_000 });
    publishClock(1100, 30_000, 10_100);
    expect(useAudioClock.getState().positionMs).toBe(1000);
    publishClock(1600, 30_000, 10_600);
    expect(useAudioClock.getState().positionMs).toBe(1600);
  });

  it('reset clears it and lets the next reading through', () => {
    publishClock(5000, 30_000, 10_000);
    resetClock();
    expect(useAudioClock.getState()).toEqual({ positionMs: 0, durationMs: 0 });
    publishClock(10, 20_000, 10_010);
    expect(useAudioClock.getState().positionMs).toBe(10);
  });
});

describe('the player feeds the clock', () => {
  const make = () => {
    let cb: ((s: EngineStatus) => void) | null = null;
    const engine: AudioEngine = {
      load: async () => undefined,
      play: () => undefined,
      pause: () => undefined,
      seekTo: async () => undefined,
      setRate: () => undefined,
      onStatus: (c) => {
        cb = c;
        return () => undefined;
      },
      release: () => undefined,
      showOnLockScreen: () => undefined,
      hideFromLockScreen: () => undefined,
    };
    const emit = (s: Partial<EngineStatus>) => cb?.({ positionMs: 0, playing: true, didJustFinish: false, error: null, ...s });
    return { engine, emit };
  };
  let emit: (s: Partial<EngineStatus>) => void = () => undefined;
  const ayahs: AyahAudio[] = [{ verseKey: '7:1', url: 'u1', segments: [] }];

  beforeEach(() => {
    jest.spyOn(AppState, 'addEventListener').mockImplementation(() => ({ remove: jest.fn() }));
    resetClock();
    // Each status arrives a second after the last, clear of the clock's throttle.
    let t = 0;
    jest.spyOn(Date, 'now').mockImplementation(() => (t += 1000));
    const main = make();
    emit = main.emit;
    setEngine(main.engine, make().engine);
  });

  it('publishes the position and duration of the ayah that is playing', async () => {
    await usePlayer.getState().playChapter(7, ayahs);
    emit({ positionMs: 0 });
    emit({ positionMs: 12_000, durationMs: 31_000 });
    expect(useAudioClock.getState()).toEqual({ positionMs: 12_000, durationMs: 31_000 });
  });

  it('is back to zero after an audio error', async () => {
    await usePlayer.getState().playChapter(7, ayahs);
    emit({ positionMs: 0 });
    emit({ positionMs: 12_000, durationMs: 31_000 });
    emit({ error: 'boom' });
    expect(useAudioClock.getState()).toEqual({ positionMs: 0, durationMs: 0 });
  });

  it('is back to zero when playback stops', async () => {
    await usePlayer.getState().playChapter(7, ayahs);
    emit({ positionMs: 0 });
    emit({ positionMs: 12_000, durationMs: 31_000 });
    usePlayer.getState().stop();
    expect(useAudioClock.getState()).toEqual({ positionMs: 0, durationMs: 0 });
  });
});
