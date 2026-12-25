import { AppState } from 'react-native';

import { queryClient } from '../../api/queryClient';
import { recitationQuery } from '../../api/recitationQuery';
import type { AyahAudio, Me } from '../../api/types';
import { useLearner } from '../../state/learner';
import { usePlayback, type PlaybackPrefs } from '../../state/playback';
import { markReaderMounted, useReaderPosition } from '../../state/readerPosition';
import { useReaderSettings } from '../../features/reader/readerSettings';
import { useAudioClock } from '../clock';
import { useDownloads } from '../downloads/store';
import type { AudioEngine, EngineStatus } from '../engine';
import { usePlayer, setEngine } from '../player';

jest.mock('../alQuranCloudCache', () => ({
  cacheAlQuranCloudAudio: jest.fn(async (url: string) => `file:///cache/${url.split('/').at(-1)}`),
  // Nothing is on the phone unless a test says so.
  cachedAlQuranCloudAudio: jest.fn(() => null),
}));
jest.mock('../../haptics', () => ({ haptics: { warn: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { haptics } = require('../../haptics') as { haptics: { warn: jest.Mock } };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { cacheAlQuranCloudAudio: mockCacheAlQuranCloudAudio, cachedAlQuranCloudAudio: mockCachedAlQuranCloudAudio } = require('../alQuranCloudCache') as {
  cacheAlQuranCloudAudio: jest.Mock;
  cachedAlQuranCloudAudio: jest.Mock;
};

class FakeEngine implements AudioEngine {
  loads: string[] = [];
  playCalls = 0;
  pauseCalls = 0;
  failNext = false;
  gates: (() => void)[] = [];
  gated = false;
  rates: number[] = [];
  rateThrows = false;
  seeks: number[] = [];
  seekGates: (() => void)[] = [];
  seekGated = false;
  /** Lock-screen calls: `show:<title>|<artist>` or `hide`. */
  lock: string[] = [];
  /** Engine calls in order, for asserting load → setRate → play. */
  calls: string[] = [];
  private cb: ((s: EngineStatus) => void) | null = null;
  async load(url: string): Promise<void> {
    this.loads.push(url);
    this.calls.push(`load:${url}`);
    if (this.gated) await new Promise<void>((r) => this.gates.push(r));
    if (this.failNext) {
      this.failNext = false;
      throw new Error('boom');
    }
  }
  play(): void {
    this.playCalls += 1;
    this.calls.push('play');
  }
  pause(): void {
    this.pauseCalls += 1;
  }
  async seekTo(ms: number): Promise<void> {
    this.seeks.push(ms);
    this.calls.push(`seek:${ms}`);
    if (this.seekGated) await new Promise<void>((r) => this.seekGates.push(r));
  }
  setRate(rate: number): void {
    if (this.rateThrows) throw new Error('unsupported');
    this.rates.push(rate);
    this.calls.push(`rate:${rate}`);
  }
  onStatus(cb: (s: EngineStatus) => void): () => void {
    this.cb = cb;
    return () => {
      this.cb = null;
    };
  }
  release(): void {}
  /** Files buffered ahead of their turn. */
  preloads: string[] = [];
  preload(url: string): void {
    this.preloads.push(url);
  }
  showOnLockScreen(meta: { title: string; artist: string }): void {
    this.lock.push(`show:${meta.title}|${meta.artist}`);
  }
  hideFromLockScreen(): void {
    this.lock.push('hide');
  }
  emit(s: Partial<EngineStatus>): void {
    this.cb?.({ positionMs: 0, playing: true, didJustFinish: false, error: null, ...s });
  }
}

const a1: AyahAudio = {
  verseKey: '1:1',
  url: 'u1',
  segments: [
    { position: 1, startMs: 0, endMs: 400 },
    { position: 2, startMs: 400, endMs: 900 },
  ],
};
const a2: AyahAudio = { verseKey: '1:2', url: 'u2', segments: [] };
const a3: AyahAudio = { verseKey: '1:3', url: 'u3', segments: [] };

/** Lets a startAyah kicked off from a status callback finish its load. */
const flush = async (): Promise<void> => {
  await Promise.resolve();
  await Promise.resolve();
};
const prefs = (p: Partial<PlaybackPrefs>): PlaybackPrefs => ({ repeatAyah: 1, repeatRange: 1, rate: 1, translationAudio: false, ...p });
/** Arms the sync window and finishes the current ayah. */
const finish = async (e: FakeEngine): Promise<void> => {
  arm(e);
  e.emit({ didJustFinish: true });
  await flush();
};

const arm = (e: FakeEngine): void => e.emit({ positionMs: 0 });

let main: FakeEngine;
let word: FakeEngine;
let appStateHandler: (s: string) => void;

/** Sets what AppState reports as the app's current state (jest's default is not a state). */
function appIs(state: string): void {
  (AppState as unknown as { currentState: string }).currentState = state;
}

beforeEach(() => {
  appIs('active');
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_t, h) => {
    appStateHandler = h as (s: string) => void;
    return { remove: jest.fn() };
  });
  main = new FakeEngine();
  word = new FakeEngine();
  haptics.warn.mockClear();
  queryClient.clear();
  useLearner.setState({ learnerId: null });
  usePlayback.setState({ prefs: {} });
  useReaderSettings.setState({ reciterId: 7, reciterKind: 'ayah', reciterSource: 'qf' });
  useReaderPosition.setState({ lastReaderPath: null });
  mockCacheAlQuranCloudAudio.mockReset();
  mockCacheAlQuranCloudAudio.mockImplementation(async (url: string) => `file:///cache/${url.split('/').at(-1)}`);
  mockCachedAlQuranCloudAudio.mockReset();
  mockCachedAlQuranCloudAudio.mockImplementation(() => null);
  setEngine(main, word);
});

describe('usePlayer', () => {
  it('loads the first ayah', async () => {
    await usePlayer.getState().playChapter(1, [a1, a2]);
    expect(main.loads).toEqual(['u1']);
    expect(usePlayer.getState().verseKey).toBe('1:1');
    expect(usePlayer.getState().playing).toBe(true);
    expect(usePlayer.getState().loading).toBe(false);
  });

  it('loads AlQuranCloud recitation from its on-device cached file', async () => {
    const url = 'https://cdn.islamic.network/quran/audio/192/ar.abdullahbasfar/1.mp3';
    useReaderSettings.getState().setReciter('ar.abdullahbasfar', 'ayah', 'alquranCloud');

    mockCachedAlQuranCloudAudio.mockImplementation((u: string) => `file:///cache/${u.split('/').at(-1)}`);

    await usePlayer.getState().playChapter(1, [{ verseKey: '1:1', url, segments: [] }]);

    expect(mockCachedAlQuranCloudAudio).toHaveBeenCalledWith(url);
    expect(main.loads).toEqual(['file:///cache/1.mp3']);
    // Already on the phone: nothing is downloaded again.
    expect(mockCacheAlQuranCloudAudio).not.toHaveBeenCalled();
  });

  it('plays an AlQuranCloud ayah from the network at once while its file is still being saved', async () => {
    const url = 'https://cdn.islamic.network/quran/audio/192/ar.abdullahbasfar/1.mp3';
    useReaderSettings.getState().setReciter('ar.abdullahbasfar', 'ayah', 'alquranCloud');
    // The download never finishes during this test.
    mockCacheAlQuranCloudAudio.mockImplementation(() => new Promise<string>(() => undefined));

    await usePlayer.getState().playChapter(1, [{ verseKey: '1:1', url, segments: [] }]);

    expect(main.loads).toEqual([url]);
    expect(usePlayer.getState().playing).toBe(true);
    expect(usePlayer.getState().loading).toBe(false);
    expect(mockCacheAlQuranCloudAudio).toHaveBeenCalledWith(url);
  });

  it('still plays an AlQuranCloud ayah when saving its file fails', async () => {
    const url = 'https://cdn.islamic.network/quran/audio/192/ar.abdullahbasfar/1.mp3';
    useReaderSettings.getState().setReciter('ar.abdullahbasfar', 'ayah', 'alquranCloud');
    mockCacheAlQuranCloudAudio.mockRejectedValue(new Error('disk full'));

    await usePlayer.getState().playChapter(1, [{ verseKey: '1:1', url, segments: [] }]);
    await flush();

    expect(main.loads).toEqual([url]);
    expect(usePlayer.getState().playing).toBe(true);
    expect(haptics.warn).not.toHaveBeenCalled();
  });

  it('refuses an AlQuranCloud address outside the provider CDN', async () => {
    useReaderSettings.getState().setReciter('ar.abdullahbasfar', 'ayah', 'alquranCloud');
    mockCachedAlQuranCloudAudio.mockImplementation(() => {
      throw new Error('Invalid AlQuranCloud audio URL');
    });

    await usePlayer.getState().playChapter(1, [{ verseKey: '1:1', url: 'https://example.com/1.mp3', segments: [] }]);

    expect(main.loads).toEqual([]);
    expect(usePlayer.getState().playing).toBe(false);
    expect(haptics.warn).toHaveBeenCalled();
  });

  it('tracks the current word from status', async () => {
    await usePlayer.getState().playChapter(1, [a1, a2]);
    arm(main);
    main.emit({ positionMs: 450 });
    expect(usePlayer.getState().word).toBe(2);
  });

  it('advances on finish and ends after the last ayah', async () => {
    await usePlayer.getState().playChapter(1, [a1, a2]);
    arm(main);
    main.emit({ didJustFinish: true });
    await Promise.resolve();
    await Promise.resolve();
    expect(main.loads).toEqual(['u1', 'u2']);
    arm(main);
    expect(usePlayer.getState().verseKey).toBe('1:2');
    arm(main);
    main.emit({ didJustFinish: true });
    const s = usePlayer.getState();
    expect(s.playing).toBe(false);
    expect(s.verseKey).toBeNull();
    expect(s.word).toBeNull();
  });

  it('starts from the given key', async () => {
    await usePlayer.getState().playChapter(1, [a1, a2], '1:2');
    expect(main.loads).toEqual(['u2']);
    expect(usePlayer.getState().verseKey).toBe('1:2');
  });

  it('sets verseKey but no word when an ayah has no segments', async () => {
    await usePlayer.getState().playChapter(1, [a2]);
    arm(main);
    main.emit({ positionMs: 500 });
    expect(usePlayer.getState().verseKey).toBe('1:2');
    expect(usePlayer.getState().word).toBeNull();
  });

  it('plays a word on a second engine and resumes the chapter after it', async () => {
    await usePlayer.getState().playChapter(1, [a1, a2]);
    await usePlayer.getState().playWord('w1');
    expect(main.pauseCalls).toBe(1);
    expect(word.loads).toEqual(['w1']);
    expect(word.playCalls).toBe(1);
    const playsBefore = main.playCalls;
    word.emit({ didJustFinish: true });
    expect(main.playCalls).toBe(playsBefore + 1);
    expect(main.loads).toEqual(['u1']);
    expect(usePlayer.getState().playing).toBe(true);
  });

  it('does not resume the chapter after a word if it was paused', async () => {
    await usePlayer.getState().playChapter(1, [a1]);
    usePlayer.getState().toggle();
    const plays = main.playCalls;
    await usePlayer.getState().playWord('w1');
    word.emit({ didJustFinish: true });
    expect(main.playCalls).toBe(plays);
    expect(usePlayer.getState().playing).toBe(false);
  });

  describe('pause', () => {
    it('pauses a playing chapter and keeps it, so it can resume later', async () => {
      await usePlayer.getState().playChapter(1, [a1, a2]);
      usePlayer.getState().pause();
      expect(main.pauseCalls).toBe(1);
      expect(usePlayer.getState()).toMatchObject({ chapter: 1, verseKey: '1:1', playing: false, loading: false });
      const plays = main.playCalls;
      usePlayer.getState().toggle();
      expect(main.playCalls).toBe(plays + 1);
      expect(usePlayer.getState().playing).toBe(true);
    });

    it('cancels an ayah still loading, and toggle reloads it later', async () => {
      main.gated = true;
      const pending = usePlayer.getState().playChapter(1, [a1, a2]);
      usePlayer.getState().pause();
      main.gates[0]();
      await pending;
      expect(main.playCalls).toBe(0);
      expect(usePlayer.getState()).toMatchObject({ chapter: 1, verseKey: '1:1', playing: false, loading: false });
      main.gated = false;
      usePlayer.getState().toggle();
      await Promise.resolve();
      await Promise.resolve();
      expect(main.loads).toEqual(['u1', 'u1']);
      expect(usePlayer.getState().playing).toBe(true);
    });

    it('stops a word clip from resuming the chapter afterwards', async () => {
      await usePlayer.getState().playChapter(1, [a1, a2]);
      await usePlayer.getState().playWord('w1');
      usePlayer.getState().pause();
      const plays = main.playCalls;
      word.emit({ didJustFinish: true });
      expect(main.playCalls).toBe(plays);
      expect(usePlayer.getState().playing).toBe(false);
    });

    it('does nothing when idle', () => {
      usePlayer.getState().pause();
      expect(main.pauseCalls).toBe(0);
      expect(usePlayer.getState().chapter).toBeNull();
    });
  });

  it('keeps the chapter playing when the app goes to the background', async () => {
    await usePlayer.getState().playChapter(1, [a1, a2]);
    appStateHandler('background');
    expect(usePlayer.getState().playing).toBe(true);
    expect(main.pauseCalls).toBe(0);
    // It still moves from ayah to ayah.
    await finish(main);
    expect(main.loads).toEqual(['u1', 'u2']);
    expect(usePlayer.getState()).toMatchObject({ verseKey: '1:2', playing: true });
  });

  it('stops a word clip in the background and lets the chapter carry on', async () => {
    await usePlayer.getState().playChapter(1, [a1, a2]);
    await usePlayer.getState().playWord('w1');
    const plays = main.playCalls;
    appStateHandler('background');
    expect(word.pauseCalls).toBe(1);
    expect(main.playCalls).toBe(plays + 1);
    expect(usePlayer.getState().playing).toBe(true);
    // The clip's own end, if it still arrives, does not play the chapter twice.
    word.emit({ didJustFinish: true });
    expect(main.playCalls).toBe(plays + 1);
  });

  describe('lock screen', () => {
    const meta = { surahName: 'Al-Fatihah', reciterName: 'Mishari Rashid al-`Afasy' };

    it('shows the surah and ayah on the lock screen and updates it per ayah', async () => {
      await usePlayer.getState().playChapter(1, [a1, a2], undefined, { meta });
      expect(main.lock).toEqual(['show:Al-Fatihah · Ayah 1|Mishari Rashid al-`Afasy']);
      await finish(main);
      expect(main.lock).toEqual([
        'show:Al-Fatihah · Ayah 1|Mishari Rashid al-`Afasy',
        'show:Al-Fatihah · Ayah 2|Mishari Rashid al-`Afasy',
      ]);
      expect(word.lock).toEqual([]);
    });

    it('falls back to the surah number and the app name', async () => {
      await usePlayer.getState().playChapter(1, [a1, a2], '1:2');
      expect(main.lock).toEqual(['show:Surah 1 · Ayah 2|Jariya']);
    });

    it('a word clip does not change the lock-screen title', async () => {
      await usePlayer.getState().playChapter(1, [a1, a2], undefined, { meta });
      await usePlayer.getState().playWord('w1');
      word.emit({ didJustFinish: true });
      expect(main.lock).toEqual(['show:Al-Fatihah · Ayah 1|Mishari Rashid al-`Afasy']);
      expect(word.lock).toEqual([]);
    });

    it('stop and range end clear the lock screen; pause keeps it', async () => {
      await usePlayer.getState().playChapter(1, [a1, a2], undefined, { meta });
      usePlayer.getState().toggle();
      usePlayer.getState().pause();
      expect(main.lock).toEqual(['show:Al-Fatihah · Ayah 1|Mishari Rashid al-`Afasy']);
      usePlayer.getState().stop();
      expect(main.lock.at(-1)).toBe('hide');

      main.lock = [];
      await usePlayer.getState().playChapter(1, [a1, a2], '1:2', { range: 'ayah', meta });
      expect(main.lock).toEqual(['show:Al-Fatihah · Ayah 2|Mishari Rashid al-`Afasy']);
      await finish(main);
      expect(usePlayer.getState()).toMatchObject({ playing: false, chapter: 1, verseKey: null });
      expect(main.lock).toEqual(['show:Al-Fatihah · Ayah 2|Mishari Rashid al-`Afasy', 'hide']);
    });

    it('a restart without meta for the same chapter keeps the names', async () => {
      await usePlayer.getState().playChapter(1, [a1, a2], undefined, { meta });
      await usePlayer.getState().playChapter(1, [a1, a2], '1:2', { range: 'ayah' });
      expect(main.lock.at(-1)).toBe('show:Al-Fatihah · Ayah 2|Mishari Rashid al-`Afasy');
      await usePlayer.getState().playChapter(2, [{ ...a2, verseKey: '2:1', url: 'v1' }]);
      expect(main.lock.at(-1)).toBe('show:Surah 2 · Ayah 1|Jariya');
    });
  });

  describe('play state follows the engine', () => {
    it('a pause from outside the app (status playing false) updates the store', async () => {
      jest.useFakeTimers();
      try {
        await usePlayer.getState().playChapter(1, [a1, a2]);
        arm(main);
        main.emit({ positionMs: 300, playing: false });
        // Applied after a short grace, in case it is the end of the ayah.
        jest.advanceTimersByTime(400);
        expect(usePlayer.getState()).toMatchObject({ playing: false, verseKey: '1:1' });
        // Play from the lock screen comes back the same way, at once.
        main.emit({ positionMs: 320, playing: true });
        expect(usePlayer.getState().playing).toBe(true);
        // The engine was never told anything by the store in between.
        expect(main.pauseCalls).toBe(0);
        // Toggle afterwards still pauses normally.
        usePlayer.getState().toggle();
        expect(usePlayer.getState().playing).toBe(false);
        expect(main.pauseCalls).toBe(1);
      } finally {
        jest.useRealTimers();
      }
    });

    it('the engine stopping at the end of an ayah is not a pause', async () => {
      jest.useFakeTimers();
      try {
        await usePlayer.getState().playChapter(1, [a1, a2], undefined, { prefs: prefs({ repeatAyah: 2 }) });
        arm(main);
        main.emit({ positionMs: 900, playing: false });
        main.emit({ positionMs: 900, playing: false, didJustFinish: true });
        await flush();
        jest.advanceTimersByTime(1000);
        expect(main.seeks).toEqual([0]);
        expect(usePlayer.getState()).toMatchObject({ playing: true, verseKey: '1:1' });
        expect(usePlayer.getState().cursor).toEqual({ index: 0, ayahRep: 2, rangeRep: 1 });
      } finally {
        jest.useRealTimers();
      }
    });

    it('an ayah file that stops at its end without didJustFinish still moves on', async () => {
      jest.useFakeTimers();
      try {
        await usePlayer.getState().playChapter(1, [a1, a2]);
        arm(main);
        main.emit({ positionMs: 9_700, durationMs: 10_000, playing: false });
        jest.advanceTimersByTime(400);
        await flush();
        expect(main.loads).toEqual(['u1', 'u2']);
        expect(usePlayer.getState()).toMatchObject({ playing: true, verseKey: '1:2' });
      } finally {
        jest.useRealTimers();
      }
    });

    it('an ayah that never starts playing is nudged, then loaded afresh', async () => {
      jest.useFakeTimers();
      try {
        await usePlayer.getState().playChapter(1, [a1, a2]);
        const plays = main.playCalls;
        main.emit({ positionMs: 0, playing: false, busy: true });
        jest.advanceTimersByTime(2500);
        expect(main.playCalls).toBe(plays + 1);
        jest.advanceTimersByTime(2500);
        await flush();
        expect(main.loads).toEqual(['u1', 'u1']);
        expect(usePlayer.getState()).toMatchObject({ playing: true, verseKey: '1:1' });
      } finally {
        jest.useRealTimers();
      }
    });

    it('an ayah that is playing is left alone by the stall watch', async () => {
      jest.useFakeTimers();
      try {
        await usePlayer.getState().playChapter(1, [a1, a2]);
        const plays = main.playCalls;
        main.emit({ positionMs: 300, playing: true });
        jest.advanceTimersByTime(6000);
        await flush();
        expect(main.playCalls).toBe(plays);
        expect(main.loads).toEqual(['u1']);
      } finally {
        jest.useRealTimers();
      }
    });

    it('an ayah file with no known length that stops after its last word still moves on', async () => {
      // Quran.com's Shuraym files have no length header, so iOS may report no duration.
      jest.useFakeTimers();
      try {
        await usePlayer.getState().playChapter(1, [a1, a2]);
        arm(main);
        main.emit({ positionMs: 950, playing: false });
        jest.advanceTimersByTime(400);
        await flush();
        expect(main.loads).toEqual(['u1', 'u2']);
        expect(usePlayer.getState()).toMatchObject({ playing: true, verseKey: '1:2' });
      } finally {
        jest.useRealTimers();
      }
    });

    it('a pause from outside well before the end of an ayah file is still a pause', async () => {
      jest.useFakeTimers();
      try {
        await usePlayer.getState().playChapter(1, [a1, a2]);
        arm(main);
        main.emit({ positionMs: 4_000, durationMs: 10_000, playing: false });
        jest.advanceTimersByTime(400);
        await flush();
        expect(main.loads).toEqual(['u1']);
        expect(usePlayer.getState()).toMatchObject({ playing: false, verseKey: '1:1' });
      } finally {
        jest.useRealTimers();
      }
    });

    it('ignores a transient playing false while an ayah starts', async () => {
      await usePlayer.getState().playChapter(1, [a1, a2]);
      // Before the engine has confirmed it is playing, a false is part of the transition.
      main.emit({ positionMs: 0, playing: false });
      expect(usePlayer.getState().playing).toBe(true);
      main.emit({ positionMs: 10, playing: true });
      // Buffering is not a pause either.
      main.emit({ positionMs: 200, playing: false, busy: true });
      expect(usePlayer.getState().playing).toBe(true);
      // Nor the end of an ayah: it advances.
      main.emit({ positionMs: 900, playing: false, didJustFinish: true });
      await flush();
      expect(main.loads).toEqual(['u1', 'u2']);
      main.emit({ positionMs: 0, playing: false });
      expect(usePlayer.getState()).toMatchObject({ playing: true, verseKey: '1:2' });
    });

    it('ignores a late playing true after an in-app pause', async () => {
      await usePlayer.getState().playChapter(1, [a1, a2]);
      arm(main);
      usePlayer.getState().toggle();
      main.emit({ positionMs: 300, playing: true });
      expect(usePlayer.getState().playing).toBe(false);
      main.emit({ positionMs: 300, playing: false });
      expect(usePlayer.getState().playing).toBe(false);
    });

    it('a pause during the rewind seek is not overridden by play', async () => {
      await usePlayer.getState().playChapter(1, [a1], undefined, { prefs: prefs({ repeatAyah: 2 }) });
      main.seekGated = true;
      arm(main);
      main.emit({ didJustFinish: true });
      expect(main.seeks).toEqual([0]);
      usePlayer.getState().toggle();
      const plays = main.playCalls;
      main.seekGates[0]();
      await flush();
      expect(main.playCalls).toBe(plays);
      expect(usePlayer.getState()).toMatchObject({ playing: false, verseKey: '1:1' });
      // Toggle resumes the rewound ayah without reloading it.
      usePlayer.getState().toggle();
      expect(main.playCalls).toBe(plays + 1);
      expect(main.loads).toEqual(['u1']);
      expect(usePlayer.getState().playing).toBe(true);
    });

    it('a pause from the lock screen while the next ayah buffers is mirrored after the confirm deadline', async () => {
      jest.useFakeTimers();
      try {
        await usePlayer.getState().playChapter(1, [a1, a2]);
        main.emit({ positionMs: 0, playing: true });
        // On to the next ayah: a new source, which buffers before it plays.
        main.emit({ positionMs: 900, playing: false, didJustFinish: true });
        await flush();
        expect(usePlayer.getState()).toMatchObject({ verseKey: '1:2', playing: true });
        main.emit({ positionMs: 0, playing: false, busy: true });
        jest.advanceTimersByTime(300);
        main.emit({ positionMs: 0, playing: false, busy: true });
        // Paused on the lock screen meanwhile: once loaded, the engine reports a pause and then
        // nothing more. For a moment that is still part of our own play command...
        jest.advanceTimersByTime(300);
        main.emit({ positionMs: 0, playing: false });
        jest.advanceTimersByTime(800);
        expect(usePlayer.getState().playing).toBe(true);
        // ...but past the deadline (1500 ms from the command, plus the 400 ms grace) it is a pause.
        jest.advanceTimersByTime(500);
        expect(usePlayer.getState()).toMatchObject({ playing: false, verseKey: '1:2' });
        expect(main.pauseCalls).toBe(0);
        // Play from the lock screen comes back at once.
        main.emit({ positionMs: 0, playing: true });
        expect(usePlayer.getState().playing).toBe(true);
      } finally {
        jest.useRealTimers();
      }
    });

    it('a disagreeing status after the confirm deadline counts at once (statuses keep coming)', async () => {
      jest.useFakeTimers();
      try {
        await usePlayer.getState().playChapter(1, [a1, a2]);
        main.emit({ positionMs: 0, playing: false, busy: true });
        jest.advanceTimersByTime(1600);
        main.emit({ positionMs: 0, playing: false });
        jest.advanceTimersByTime(400);
        expect(usePlayer.getState().playing).toBe(false);
      } finally {
        jest.useRealTimers();
      }
    });

    it('a slow start that plays within the deadline is not a pause', async () => {
      jest.useFakeTimers();
      try {
        await usePlayer.getState().playChapter(1, [a1, a2]);
        main.emit({ positionMs: 0, playing: false });
        jest.advanceTimersByTime(1000);
        main.emit({ positionMs: 0, playing: false, busy: true });
        main.emit({ positionMs: 10, playing: true });
        jest.advanceTimersByTime(3000);
        expect(usePlayer.getState().playing).toBe(true);
      } finally {
        jest.useRealTimers();
      }
    });

    it('a pause while the next ayah loads is not overridden by play', async () => {
      await usePlayer.getState().playChapter(1, [a1, a2]);
      main.gated = true;
      arm(main);
      main.emit({ didJustFinish: true });
      await flush();
      expect(usePlayer.getState()).toMatchObject({ verseKey: '1:2', loading: true });
      usePlayer.getState().toggle();
      const plays = main.playCalls;
      main.gates[0]();
      await flush();
      expect(main.playCalls).toBe(plays);
      expect(usePlayer.getState()).toMatchObject({ playing: false, loading: false, verseKey: '1:2' });
    });
  });

  it('toggle after the end restarts from the first ayah', async () => {
    await usePlayer.getState().playChapter(1, [a1, a2]);
    arm(main);
    main.emit({ didJustFinish: true });
    await Promise.resolve();
    await Promise.resolve();
    arm(main);
    main.emit({ didJustFinish: true });
    usePlayer.getState().toggle();
    await new Promise((r) => setTimeout(r, 0));
    expect(main.loads).toEqual(['u1', 'u2', 'u1']);
    expect(usePlayer.getState().playing).toBe(true);
    expect(usePlayer.getState().verseKey).toBe('1:1');
  });

  it('toggle resumes a paused ayah without reloading', async () => {
    await usePlayer.getState().playChapter(1, [a1, a2]);
    usePlayer.getState().toggle();
    expect(usePlayer.getState().playing).toBe(false);
    usePlayer.getState().toggle();
    expect(usePlayer.getState().playing).toBe(true);
    expect(main.loads).toEqual(['u1']);
  });

  it('stops and warns when the engine fails to load', async () => {
    main.failNext = true;
    await usePlayer.getState().playChapter(1, [a1]);
    const s = usePlayer.getState();
    expect(s.playing).toBe(false);
    expect(s.loading).toBe(false);
    expect(haptics.warn).toHaveBeenCalled();
  });

  it('lets only the newest playChapter win when loads overlap', async () => {
    main.gated = true;
    const first = usePlayer.getState().playChapter(1, [a1, a2]);
    const second = usePlayer.getState().playChapter(2, [{ ...a2, verseKey: '2:1', url: 'v1' }]);
    main.gates[1]();
    await second;
    main.gates[0]();
    await first;
    const s = usePlayer.getState();
    expect(s.chapter).toBe(2);
    expect(s.verseKey).toBe('2:1');
    expect(s.playing).toBe(true);
    expect(main.playCalls).toBe(1);
  });

  it('stop clears everything', async () => {
    await usePlayer.getState().playChapter(1, [a1]);
    usePlayer.getState().stop();
    expect(usePlayer.getState()).toMatchObject({
      chapter: null,
      verseKey: null,
      word: null,
      playing: false,
    });
  });

  it('stops and warns once when an error status arrives during playback', async () => {
    await usePlayer.getState().playChapter(1, [a1, a2]);
    main.emit({ error: 'decoder failed' });
    expect(usePlayer.getState().playing).toBe(false);
    expect(usePlayer.getState().loading).toBe(false);
    expect(haptics.warn).toHaveBeenCalledTimes(1);
  });

  it('resumes the chapter when a word errors', async () => {
    await usePlayer.getState().playChapter(1, [a1]);
    await usePlayer.getState().playWord('w1');
    const plays = main.playCalls;
    word.emit({ error: 'bad url' });
    expect(main.playCalls).toBe(plays + 1);
    expect(usePlayer.getState().playing).toBe(true);
  });

  it('still resumes the chapter after a double word tap', async () => {
    await usePlayer.getState().playChapter(1, [a1]);
    await usePlayer.getState().playWord('w1');
    await usePlayer.getState().playWord('w2');
    const plays = main.playCalls;
    word.emit({ didJustFinish: true });
    expect(main.playCalls).toBe(plays + 1);
    expect(usePlayer.getState().playing).toBe(true);
  });

  it('ignores stale statuses from the previous ayah after a load', async () => {
    await usePlayer.getState().playChapter(1, [a1, a2]);
    arm(main);
    main.emit({ didJustFinish: true });
    await Promise.resolve();
    await Promise.resolve();
    expect(usePlayer.getState().verseKey).toBe('1:2');
    main.emit({ positionMs: 4000, didJustFinish: true });
    expect(main.loads).toEqual(['u1', 'u2']);
    expect(usePlayer.getState().verseKey).toBe('1:2');
    expect(usePlayer.getState().playing).toBe(true);
  });

  it('does not set a stale word on a new ayah', async () => {
    await usePlayer.getState().playChapter(1, [a2, a1]);
    arm(main);
    main.emit({ didJustFinish: true });
    await Promise.resolve();
    await Promise.resolve();
    main.emit({ positionMs: 8000 });
    expect(usePlayer.getState().word).toBeNull();
    main.emit({ positionMs: 50 });
    main.emit({ positionMs: 450 });
    expect(usePlayer.getState().word).toBe(2);
  });

  it('does not resume a chapter in the background after a word over a paused chapter', async () => {
    await usePlayer.getState().playChapter(1, [a1]);
    usePlayer.getState().toggle();
    await usePlayer.getState().playWord('w1');
    appStateHandler('background');
    expect(word.pauseCalls).toBe(1);
    const plays = main.playCalls;
    word.emit({ didJustFinish: true });
    expect(main.playCalls).toBe(plays);
    expect(usePlayer.getState().playing).toBe(false);
  });

  it('fires warn once for repeated error statuses and still allows a new chapter', async () => {
    await usePlayer.getState().playChapter(1, [a1, a2]);
    main.emit({ error: 'x' });
    main.emit({ error: 'x' });
    expect(haptics.warn).toHaveBeenCalledTimes(1);
    await usePlayer.getState().playChapter(1, [a1, a2]);
    expect(usePlayer.getState().playing).toBe(true);
    expect(main.loads).toEqual(['u1', 'u1']);
  });

  it('warns once for repeated word errors', async () => {
    await usePlayer.getState().playChapter(1, [a1]);
    await usePlayer.getState().playWord('w1');
    word.emit({ error: 'x' });
    word.emit({ error: 'x' });
    expect(haptics.warn).toHaveBeenCalledTimes(1);
  });

  it('trusts the next status after 1000 ms without a sync', async () => {
    jest.useFakeTimers();
    try {
      await usePlayer.getState().playChapter(1, [a1, a2]);
      main.emit({ positionMs: 2000 });
      expect(usePlayer.getState().word).toBeNull();
      jest.advanceTimersByTime(1100);
      main.emit({ positionMs: 450 });
      expect(usePlayer.getState().word).toBe(2);
      main.emit({ didJustFinish: true });
      await Promise.resolve();
      await Promise.resolve();
      expect(usePlayer.getState().verseKey).toBe('1:2');
    } finally {
      jest.useRealTimers();
    }
  });

  describe('repeat, range and speed', () => {
    it('repeats an ayah and then advances', async () => {
      await usePlayer.getState().playChapter(1, [a1, a2], undefined, { prefs: prefs({ repeatAyah: 2 }) });
      expect(usePlayer.getState().range).toEqual({ first: 0, last: 1 });
      expect(usePlayer.getState().cursor).toEqual({ index: 0, ayahRep: 1, rangeRep: 1 });
      await finish(main);
      // A repeat rewinds the loaded ayah; it never reloads the same source.
      expect(main.loads).toEqual(['u1']);
      expect(main.seeks).toEqual([0]);
      expect(usePlayer.getState()).toMatchObject({ verseKey: '1:1', playing: true });
      expect(usePlayer.getState().cursor).toEqual({ index: 0, ayahRep: 2, rangeRep: 1 });
      await finish(main);
      expect(main.loads).toEqual(['u1', 'u2']);
      expect(main.seeks).toEqual([0]);
      expect(usePlayer.getState().verseKey).toBe('1:2');
    });

    it('maps the range options to ayah indexes', async () => {
      await usePlayer.getState().playChapter(1, [a1, a2, a3], '1:2', { range: 'ayah' });
      expect(usePlayer.getState().range).toEqual({ first: 1, last: 1 });
      await usePlayer.getState().playChapter(1, [a1, a2, a3], '1:2');
      expect(usePlayer.getState().range).toEqual({ first: 1, last: 2 });
      await usePlayer.getState().playChapter(1, [a1, a2, a3], '1:2', { range: 'surah' });
      expect(usePlayer.getState().range).toEqual({ first: 0, last: 2 });
      expect(usePlayer.getState().verseKey).toBe('1:2');
    });

    it('repeats a range from its first ayah', async () => {
      await usePlayer.getState().playChapter(1, [a1, a2, a3], '1:2', { prefs: prefs({ repeatRange: 2 }) });
      await finish(main);
      await finish(main);
      expect(main.loads).toEqual(['u2', 'u3', 'u2']);
      expect(usePlayer.getState().cursor).toEqual({ index: 1, ayahRep: 1, rangeRep: 2 });
    });

    it('stop mid-repeat clears repeat state; next play starts at repeat 1', async () => {
      await usePlayer.getState().playChapter(1, [a1, a2], undefined, { prefs: prefs({ repeatAyah: 3 }) });
      await finish(main);
      expect(usePlayer.getState().cursor).toEqual({ index: 0, ayahRep: 2, rangeRep: 1 });
      usePlayer.getState().stop();
      expect(usePlayer.getState()).toMatchObject({ range: null, cursor: null, chapter: null, verseKey: null });
      await usePlayer.getState().playChapter(1, [a1, a2], undefined, { prefs: prefs({ repeatAyah: 3 }) });
      expect(usePlayer.getState().cursor).toEqual({ index: 0, ayahRep: 1, rangeRep: 1 });
      // A stale finish from before stop must not count as a repeat.
      main.emit({ positionMs: 4000, didJustFinish: true });
      await flush();
      expect(usePlayer.getState().cursor).toEqual({ index: 0, ayahRep: 1, rangeRep: 1 });
    });

    it('range end stops with playing false and chapter kept', async () => {
      await usePlayer.getState().playChapter(1, [a1, a2, a3], '1:2', { range: 'ayah', prefs: prefs({ repeatAyah: 2 }) });
      await finish(main);
      expect(usePlayer.getState().verseKey).toBe('1:2');
      await finish(main);
      expect(main.loads).toEqual(['u2']);
      expect(main.seeks).toEqual([0]);
      expect(usePlayer.getState()).toMatchObject({ playing: false, chapter: 1, verseKey: null, word: null });
      // Toggle afterwards replays the range from its start.
      usePlayer.getState().toggle();
      await flush();
      expect(main.loads).toEqual(['u2', 'u2']);
      expect(usePlayer.getState()).toMatchObject({ verseKey: '1:2', playing: true });
      expect(usePlayer.getState().cursor).toEqual({ index: 1, ayahRep: 1, rangeRep: 1 });
    });

    it('a range change while paused applies on resume: "This ayah" ends after the paused ayah', async () => {
      const five = [a1, a2, a3, { verseKey: '1:4', url: 'u4', segments: [] }, { verseKey: '1:5', url: 'u5', segments: [] }, { verseKey: '1:6', url: 'u6', segments: [] }];
      await usePlayer.getState().playChapter(1, five, '1:5', { range: 'surah' });
      usePlayer.getState().toggle();
      expect(usePlayer.getState()).toMatchObject({ playing: false, verseKey: '1:5' });
      usePlayer.getState().setRange('ayah');
      expect(usePlayer.getState().range).toEqual({ first: 4, last: 4 });
      expect(usePlayer.getState().cursor).toEqual({ index: 4, ayahRep: 1, rangeRep: 1 });
      // Re-scoping plays nothing and loads nothing.
      expect(usePlayer.getState().playing).toBe(false);
      expect(main.loads).toEqual(['u5']);
      // Play resumes the same ayah where it paused, then the recitation ends there.
      usePlayer.getState().toggle();
      expect(main.loads).toEqual(['u5']);
      expect(usePlayer.getState().playing).toBe(true);
      await finish(main);
      expect(main.loads).toEqual(['u5']);
      expect(usePlayer.getState()).toMatchObject({ playing: false, verseKey: null, chapter: 1 });
    });

    it('a range change while paused: "From this ayah" starts the range at the paused ayah', async () => {
      await usePlayer.getState().playChapter(1, [a1, a2, a3], '1:2', { range: 'surah', prefs: prefs({ repeatAyah: 2 }) });
      await finish(main);
      expect(usePlayer.getState().cursor).toEqual({ index: 1, ayahRep: 2, rangeRep: 1 });
      usePlayer.getState().toggle();
      usePlayer.getState().setRange('from');
      expect(usePlayer.getState().range).toEqual({ first: 1, last: 2 });
      // The repeats count afresh.
      expect(usePlayer.getState().cursor).toEqual({ index: 1, ayahRep: 1, rangeRep: 1 });
      usePlayer.getState().setRange('surah');
      expect(usePlayer.getState().range).toEqual({ first: 0, last: 2 });
    });

    it('a range change after the end applies to the next Play', async () => {
      await usePlayer.getState().playChapter(1, [a1, a2, a3], '1:3');
      await finish(main);
      expect(usePlayer.getState()).toMatchObject({ playing: false, verseKey: null });
      usePlayer.getState().setRange('surah');
      usePlayer.getState().toggle();
      await flush();
      expect(main.loads).toEqual(['u3', 'u1']);
      expect(usePlayer.getState()).toMatchObject({ verseKey: '1:1', playing: true, range: { first: 0, last: 2 } });
    });

    it('setRange does nothing once stopped', async () => {
      usePlayer.getState().setRange('ayah');
      expect(usePlayer.getState()).toMatchObject({ range: null, cursor: null });
    });

    it('applies the rate to the engine', async () => {
      await usePlayer.getState().playChapter(1, [a1, a2], undefined, { prefs: prefs({ rate: 1.5 }) });
      expect(main.calls).toEqual(['load:u1', 'rate:1.5', 'play']);
      expect(usePlayer.getState().canSetRate).toBe(true);
      // Set again after every load, before play, so it never relies on surviving a source change.
      await finish(main);
      expect(main.calls).toEqual(['load:u1', 'rate:1.5', 'play', 'load:u2', 'rate:1.5', 'play']);
    });

    it('rewinds with seekTo(0) once per repeat and re-arms word sync', async () => {
      await usePlayer.getState().playChapter(1, [a1], undefined, { prefs: prefs({ repeatAyah: 3, rate: 1.25 }) });
      arm(main);
      main.emit({ positionMs: 450 });
      expect(usePlayer.getState().word).toBe(2);
      main.emit({ positionMs: 900, didJustFinish: true });
      await flush();
      expect(main.calls.slice(3)).toEqual(['seek:0', 'rate:1.25', 'play']);
      expect(usePlayer.getState().word).toBeNull();
      // A stale end-of-source status after the seek is ignored until a position near the start.
      main.emit({ positionMs: 900, didJustFinish: true });
      await flush();
      expect(main.seeks).toEqual([0]);
      main.emit({ positionMs: 50 });
      main.emit({ positionMs: 450 });
      expect(usePlayer.getState().word).toBe(2);
      await finish(main);
      expect(main.loads).toEqual(['u1']);
      expect(main.seeks).toEqual([0, 0]);
      expect(usePlayer.getState().cursor).toEqual({ index: 0, ayahRep: 3, rangeRep: 1 });
      await finish(main);
      expect(main.seeks).toEqual([0, 0]);
      expect(usePlayer.getState()).toMatchObject({ playing: false, chapter: 1, verseKey: null });
    });

    it('stop during a rewind does not resume playback', async () => {
      await usePlayer.getState().playChapter(1, [a1], undefined, { prefs: prefs({ repeatAyah: 2 }) });
      arm(main);
      main.emit({ didJustFinish: true });
      usePlayer.getState().stop();
      const plays = main.playCalls;
      await flush();
      expect(main.playCalls).toBe(plays);
      expect(usePlayer.getState().playing).toBe(false);
    });

    it("uses the active learner's saved prefs and follows a rate change mid-play", async () => {
      const me = { account: null, learners: [{ id: 'L1', kind: 'self' }], consent: {}, email: null } as unknown as Me;
      queryClient.setQueryData(['me'], me);
      usePlayback.getState().setPrefs('L1', { rate: 1.25, repeatAyah: 2 });
      expect(usePlayback.getState().prefsFor('L1')).toEqual({ autoAdvance: false, repeatAyah: 2, repeatRange: 1, rate: 1.25, translationAudio: false });
      expect(usePlayback.getState().prefsFor('other')).toEqual({ autoAdvance: false, repeatAyah: 1, repeatRange: 1, rate: 1, translationAudio: false });
      // Stable between calls, so it can be used as a selector.
      expect(usePlayback.getState().prefsFor('L1')).toBe(usePlayback.getState().prefsFor('L1'));
      expect(usePlayback.getState().prefsFor(null)).toBe(usePlayback.getState().prefsFor('other'));
      await usePlayer.getState().playChapter(1, [a1, a2]);
      expect(main.rates.at(-1)).toBe(1.25);
      await finish(main);
      expect(main.loads).toEqual(['u1']);
      expect(main.seeks).toEqual([0]);
      usePlayback.getState().setPrefs('L1', { rate: 0.75 });
      expect(main.rates.at(-1)).toBe(0.75);
    });

    it('marks the rate unsupported when the engine throws', async () => {
      main.rateThrows = true;
      await usePlayer.getState().playChapter(1, [a1], undefined, { prefs: prefs({ rate: 1.25 }) });
      expect(usePlayer.getState().canSetRate).toBe(false);
      expect(usePlayer.getState().playing).toBe(true);
    });
  });

  it('Continue follows verseKey after the reader closes', async () => {
    useReaderPosition.setState({ lastReaderPath: '/reader/1' });
    const unmount = markReaderMounted(1);
    await usePlayer.getState().playChapter(1, [a1, a2, a3]);
    await finish(main);
    expect(usePlayer.getState().verseKey).toBe('1:2');
    // The mounted reader saves its own position.
    expect(useReaderPosition.getState().lastReaderPath).toBe('/reader/1');
    unmount();
    await finish(main);
    expect(usePlayer.getState().verseKey).toBe('1:3');
    expect(useReaderPosition.getState().lastReaderPath).toBe('/reader/1?verse=3');
    // The end clears verseKey; the last place stays.
    await finish(main);
    expect(useReaderPosition.getState().lastReaderPath).toBe('/reader/1?verse=3');
  });

  it('Continue follows with the reader open while the app is in the background (phone locked)', async () => {
    useReaderPosition.setState({ lastReaderPath: '/reader/1' });
    const unmount = markReaderMounted(1);
    try {
      await usePlayer.getState().playChapter(1, [a1, a2, a3]);
      appIs('background');
      await finish(main);
      expect(useReaderPosition.getState().lastReaderPath).toBe('/reader/1?verse=2');
      // Back in front, the open reader saves its own place again.
      appIs('active');
      await finish(main);
      expect(useReaderPosition.getState().lastReaderPath).toBe('/reader/1?verse=2');
    } finally {
      unmount();
    }
  });

  it('an open reader of another surah keeps its own saved place while this one plays', async () => {
    useReaderPosition.setState({ lastReaderPath: '/reader/2' });
    const unmount = markReaderMounted(2);
    await usePlayer.getState().playChapter(1, [a1, a2]);
    await finish(main);
    expect(useReaderPosition.getState().lastReaderPath).toBe('/reader/2');
    unmount();
    // With the reader closed, Continue follows the recitation again.
    await usePlayer.getState().playChapter(1, [a1, a2]);
    await finish(main);
    expect(useReaderPosition.getState().lastReaderPath).toBe('/reader/1?verse=2');
  });

  it('plays on the first Play after launch, before any engine exists', async () => {
    try {
      await jest.isolateModulesAsync(async () => {
        const made: FakeEngine[] = [];
        jest.doMock('../engine', () => ({
          createReciteEngine: () => {
            const e = new FakeEngine();
            made.push(e);
            return e;
          },
        }));
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const fresh = (require('../player') as typeof import('../player')).usePlayer;
        await fresh.getState().playChapter(1, [a1, a2], undefined, { meta: { surahName: 'Al-Fatihah' } });
        expect(made[0].loads).toEqual(['u1']);
        expect(made[0].lock).toEqual(['show:Al-Fatihah · Ayah 1|Jariya']);
        expect(fresh.getState()).toMatchObject({ chapter: 1, verseKey: '1:1', playing: true, loading: false });
      });
    } finally {
      // Even when an expectation fails, later tests get the real engine module back.
      jest.dontMock('../engine');
    }
  });
});

describe('chapter-file recitation intervals', () => {
  const chapterAyahs: AyahAudio[] = [
    {
      verseKey: '2:1',
      url: 'https://audio.example/surah-2.mp3',
      startMs: 1000,
      endMs: 2000,
      segments: [{ position: 1, startMs: 1200, endMs: 1500 }],
    },
    {
      verseKey: '2:2',
      url: 'https://audio.example/surah-2.mp3',
      startMs: 2200,
      endMs: 3000,
      segments: [{ position: 1, startMs: 2300, endMs: 2600 }],
    },
  ];

  beforeEach(() => {
    useReaderSettings.setState({ reciterId: 97, reciterKind: 'chapter' });
  });

  it('loads a chapter once, seeks to each ayah interval, and highlights absolute word timings', async () => {
    await usePlayer.getState().playChapter(2, chapterAyahs);
    expect(main.loads).toEqual(['https://audio.example/surah-2.mp3']);
    expect(main.seeks).toEqual([1000]);

    main.emit({ positionMs: 1000 });
    const clockNow = Date.now();
    const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(clockNow + 600);
    main.emit({ positionMs: 1300 });
    nowSpy.mockRestore();
    expect(usePlayer.getState().word).toBe(1);
    expect(useAudioClock.getState()).toMatchObject({ positionMs: 300, durationMs: 1000 });

    // The breath between two ayat is played through: the first stays lit until the second begins.
    const pausesBefore = main.pauseCalls;
    main.emit({ positionMs: 2000 });
    await flush();
    expect(usePlayer.getState().verseKey).toBe('2:1');
    main.emit({ positionMs: 2200 });
    await flush();
    expect(usePlayer.getState()).toMatchObject({ verseKey: '2:2', playing: true });
    expect(main.loads).toEqual(['https://audio.example/surah-2.mp3']);
    expect(main.seeks).toEqual([1000]);
    expect(main.pauseCalls).toBe(pausesBefore);

    main.emit({ positionMs: 3000 });
    expect(usePlayer.getState()).toMatchObject({ chapter: 2, verseKey: null, playing: false });
  });

  describe('the basmala at the top of a surah file', () => {
    const withBasmala = (chapter: number): AyahAudio[] => [
      { verseKey: `${chapter}:1`, url: 'https://audio.example/s.mp3', startMs: 4920, endMs: 6000, segments: [{ position: 1, startMs: 4920, endMs: 5500 }] },
      { verseKey: `${chapter}:2`, url: 'https://audio.example/s.mp3', startMs: 6000, endMs: 7000, segments: [{ position: 1, startMs: 6000, endMs: 6500 }] },
    ];

    it('plays from the top of the file, then the first ayah follows without a seek', async () => {
      await usePlayer.getState().playChapter(2, withBasmala(2));
      expect(main.seeks).toEqual([]);
      expect(usePlayer.getState()).toMatchObject({ verseKey: '2:1', phase: 'bismillah', playing: true });
      expect(main.lock.at(-1)).toContain('|Bismillah');
      main.emit({ positionMs: 0 });
      main.emit({ positionMs: 3000 });
      expect(usePlayer.getState()).toMatchObject({ phase: 'bismillah', word: null });
      expect(useAudioClock.getState().durationMs).toBe(4920);
      main.emit({ positionMs: 4950 });
      expect(usePlayer.getState()).toMatchObject({ verseKey: '2:1', phase: 'recitation', word: 1 });
      main.emit({ positionMs: 6000 });
      await flush();
      expect(usePlayer.getState()).toMatchObject({ verseKey: '2:2', playing: true });
      expect(main.seeks).toEqual([]);
      expect(main.loads).toEqual(['https://audio.example/s.mp3']);
    });

    it('is skipped in At-Tawbah and Al-Fatihah', async () => {
      await usePlayer.getState().playChapter(9, withBasmala(9));
      expect(main.seeks).toEqual([4920]);
      expect(usePlayer.getState().phase).toBe('recitation');
      await usePlayer.getState().playChapter(1, withBasmala(1));
      expect(main.seeks).toEqual([4920, 4920]);
      expect(usePlayer.getState().phase).toBe('recitation');
    });

    it('is skipped when playing starts after the first ayah', async () => {
      await usePlayer.getState().playChapter(2, withBasmala(2), '2:2');
      expect(main.seeks).toEqual([6000]);
      expect(usePlayer.getState().phase).toBe('recitation');
    });

    it('plays again each time the surah starts over', async () => {
      await usePlayer.getState().playChapter(2, withBasmala(2));
      main.emit({ positionMs: 0 });
      main.emit({ positionMs: 4950 });
      expect(usePlayer.getState().phase).toBe('recitation');
      await usePlayer.getState().playChapter(2, withBasmala(2));
      expect(usePlayer.getState().phase).toBe('bismillah');
      await usePlayer.getState().playChapter(3, withBasmala(3));
      expect(usePlayer.getState().phase).toBe('bismillah');
    });

    it('is not repeated when the first ayah repeats, and the repeat still lights its words', async () => {
      await usePlayer.getState().playChapter(2, withBasmala(2), undefined, { prefs: prefs({ repeatAyah: 2 }) });
      main.emit({ positionMs: 0 });
      main.emit({ positionMs: 4950 });
      main.emit({ positionMs: 6000 });
      await flush();
      expect(main.seeks).toEqual([4920]);
      expect(usePlayer.getState()).toMatchObject({ verseKey: '2:1', phase: 'recitation' });
      main.emit({ positionMs: 4950 });
      expect(usePlayer.getState()).toMatchObject({ verseKey: '2:1', word: 1 });
    });

    it('is not played when the file opens with only a moment of silence', async () => {
      const short = withBasmala(2).map((a, i) => (i === 0 ? { ...a, startMs: 400 } : a));
      await usePlayer.getState().playChapter(2, short);
      expect(main.seeks).toEqual([400]);
      expect(usePlayer.getState().phase).toBe('recitation');
    });
  });

  it('lights the next ayah and its first word in the same report, a moment ahead of a late one', async () => {
    const flowing: AyahAudio[] = [
      { ...chapterAyahs[0], startMs: 1000, endMs: 2000 },
      { ...chapterAyahs[1], startMs: 2000, endMs: 3000, segments: [{ position: 1, startMs: 2000, endMs: 2600 }] },
    ];
    await usePlayer.getState().playChapter(2, flowing);
    main.emit({ positionMs: 1000 });
    // Reports come every 100 ms; one landing just short of the boundary would otherwise be 100 ms late.
    main.emit({ positionMs: 1960 });
    expect(usePlayer.getState()).toMatchObject({ verseKey: '2:2', word: 1 });
    expect(main.seeks).toEqual([1000]);
  });

  it('does not look ahead while paused', async () => {
    const flowing: AyahAudio[] = [
      { ...chapterAyahs[0], startMs: 1000, endMs: 2000 },
      { ...chapterAyahs[1], startMs: 2000, endMs: 3000 },
    ];
    await usePlayer.getState().playChapter(2, flowing);
    main.emit({ positionMs: 1000 });
    main.emit({ positionMs: 1960, playing: false });
    expect(usePlayer.getState().verseKey).toBe('2:1');
  });

  it('catches up in one report when the audio is already several ayat on', async () => {
    const many: AyahAudio[] = [1, 2, 3, 4].map((n) => ({
      verseKey: `2:${n}`,
      url: 'https://audio.example/surah-2.mp3',
      startMs: n * 1000,
      endMs: n * 1000 + 900,
      segments: [{ position: 1, startMs: n * 1000 + 100, endMs: n * 1000 + 800 }],
    }));
    await usePlayer.getState().playChapter(2, many);
    main.emit({ positionMs: 1000 });
    main.emit({ positionMs: 3400 });
    expect(usePlayer.getState()).toMatchObject({ verseKey: '2:3', word: 1, playing: true });
    expect(usePlayer.getState().cursor).toMatchObject({ index: 2 });
    expect(main.seeks).toEqual([1000]);
  });

  it('seeks rather than plays on when the next ayah starts far from where this one ends', async () => {
    const apart: AyahAudio[] = [
      { ...chapterAyahs[0], startMs: 1000, endMs: 2000 },
      { ...chapterAyahs[1], startMs: 40_000, endMs: 41_000 },
    ];
    await usePlayer.getState().playChapter(2, apart);
    main.emit({ positionMs: 1000 });
    // No early handover either: the ayah plays to its own end before the seek.
    main.emit({ positionMs: 1960 });
    expect(usePlayer.getState().verseKey).toBe('2:1');
    main.emit({ positionMs: 2000 });
    await flush();
    expect(usePlayer.getState().verseKey).toBe('2:2');
    expect(main.seeks).toEqual([1000, 40_000]);
  });

  it('starts a tapped ayah at its own beginning and follows on from there', async () => {
    await usePlayer.getState().playChapter(2, chapterAyahs, '2:2');
    expect(usePlayer.getState().verseKey).toBe('2:2');
    expect(main.seeks).toEqual([2200]);
    // A stale report from before the seek must not move the highlight.
    main.emit({ positionMs: 1100 });
    expect(usePlayer.getState().verseKey).toBe('2:2');
    main.emit({ positionMs: 2200 });
    expect(usePlayer.getState()).toMatchObject({ verseKey: '2:2', playing: true });
  });

  it('keeps playing straight into the next ayah when the file runs on without a gap', async () => {
    const flowing: AyahAudio[] = [
      { ...chapterAyahs[0], startMs: 1000, endMs: 2000 },
      { ...chapterAyahs[1], startMs: 2000, endMs: 3000, segments: [{ position: 1, startMs: 2100, endMs: 2600 }] },
    ];
    await usePlayer.getState().playChapter(2, flowing);
    main.emit({ positionMs: 1000 });
    const pausesBefore = main.pauseCalls;
    // The status tick lands a little past the boundary, as it does on a device.
    main.emit({ positionMs: 2070 });
    await flush();
    expect(usePlayer.getState()).toMatchObject({ verseKey: '2:2', playing: true });
    expect(main.seeks).toEqual([1000]);
    expect(main.pauseCalls).toBe(pausesBefore);

    main.emit({ positionMs: 2200 });
    expect(usePlayer.getState().word).toBe(1);
    main.emit({ positionMs: 3000 });
    expect(usePlayer.getState()).toMatchObject({ verseKey: null, playing: false });
  });

  it('repeats an ayah by seeking to its chapter-file start, without loading the file again', async () => {
    await usePlayer.getState().playChapter(2, chapterAyahs, undefined, {
      range: 'ayah',
      prefs: prefs({ repeatAyah: 2 }),
    });
    main.emit({ positionMs: 1000 });
    main.emit({ positionMs: 2000 });
    await flush();
    expect(usePlayer.getState().cursor).toEqual({ index: 0, ayahRep: 2, rangeRep: 1 });
    expect(main.loads).toEqual(['https://audio.example/surah-2.mp3']);
    expect(main.seeks).toEqual([1000, 1000]);

    main.emit({ positionMs: 1000 });
    main.emit({ positionMs: 2000 });
    expect(usePlayer.getState().verseKey).toBeNull();
  });

  it('waits for translation audio to finish instead of comparing its clock with the ayah interval', async () => {
    await usePlayer.getState().playChapter(2, chapterAyahs, undefined, {
      prefs: prefs({ translationAudio: true }),
    });
    main.emit({ positionMs: 1000 });
    main.emit({ positionMs: 2000 });
    await flush();
    expect(usePlayer.getState().phase).toBe('translation');

    main.emit({ positionMs: 0 });
    const clockNow = Date.now();
    const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(clockNow + 600);
    main.emit({ positionMs: 2500 });
    nowSpy.mockRestore();
    expect(usePlayer.getState()).toMatchObject({ verseKey: '2:1', phase: 'translation' });
    expect(useAudioClock.getState().positionMs).toBe(2500);
    main.emit({ didJustFinish: true });
    await flush();
    expect(usePlayer.getState().verseKey).toBe('2:2');
    expect(main.loads).toEqual([
      'https://audio.example/surah-2.mp3',
      expect.stringMatching(/\/002001\.mp3$/),
      'https://audio.example/surah-2.mp3',
    ]);
  });

  it('a new reciter chosen while playing carries on from the same ayah in the new voice', async () => {
    const other: AyahAudio[] = [
      { verseKey: '2:1', url: 'https://other.example/1.mp3', segments: [] },
      { verseKey: '2:2', url: 'https://other.example/2.mp3', segments: [] },
      { verseKey: '2:3', url: 'https://other.example/3.mp3', segments: [] },
    ];
    queryClient.setQueryData(['reciters', 'catalog-v8'], [{ id: 5, kind: 'ayah', source: 'qf', name: 'New Voice' }]);
    const fetchQuery = jest.spyOn(queryClient, 'fetchQuery').mockResolvedValue(other);
    try {
      await usePlayer.getState().playChapter(2, chapterAyahs, '2:2', { range: 'from' });
      useReaderSettings.setState({ reciterId: 5, reciterKind: 'ayah', reciterSource: 'qf' });
      await flush();
      expect(fetchQuery.mock.calls[0]?.[0].queryKey).toEqual(recitationQuery(5, 2, 'ayah', 'qf').queryKey);
      expect(main.loads.at(-1)).toBe('https://other.example/2.mp3');
      expect(usePlayer.getState()).toMatchObject({ playing: true, verseKey: '2:2', range: { first: 1, last: 1 } });
      expect(main.lock.at(-1)).toContain('|New Voice');
    } finally {
      fetchQuery.mockRestore();
    }
  });

  it('a new reciter chosen while paused stays on the same ayah, and Play goes on there in the new voice', async () => {
    const other: AyahAudio[] = [
      { verseKey: '2:1', url: 'https://other.example/1.mp3', segments: [] },
      { verseKey: '2:2', url: 'https://other.example/2.mp3', segments: [] },
      { verseKey: '2:3', url: 'https://other.example/3.mp3', segments: [] },
    ];
    const fetchQuery = jest.spyOn(queryClient, 'fetchQuery').mockResolvedValue(other);
    try {
      await usePlayer.getState().playChapter(2, chapterAyahs, '2:2', { range: 'from' });
      usePlayer.getState().pause();
      const loads = main.loads.length;
      useReaderSettings.setState({ reciterId: 5, reciterKind: 'ayah', reciterSource: 'qf' });
      await flush();
      expect(main.loads.length).toBe(loads);
      expect(usePlayer.getState()).toMatchObject({ chapter: 2, verseKey: '2:2', playing: false, loading: false });
      usePlayer.getState().toggle();
      await flush();
      expect(main.loads.at(-1)).toBe('https://other.example/2.mp3');
      expect(usePlayer.getState()).toMatchObject({ verseKey: '2:2', playing: true });
    } finally {
      fetchQuery.mockRestore();
    }
  });

  it('a new reciter without the paused ayah puts the old recitation away', async () => {
    const fetchQuery = jest.spyOn(queryClient, 'fetchQuery').mockResolvedValue([{ verseKey: '2:1', url: 'https://other.example/1.mp3', segments: [] }]);
    try {
      await usePlayer.getState().playChapter(2, chapterAyahs, '2:2', { range: 'from' });
      usePlayer.getState().pause();
      useReaderSettings.setState({ reciterId: 5, reciterKind: 'ayah', reciterSource: 'qf' });
      await flush();
      expect(usePlayer.getState()).toMatchObject({ chapter: null, verseKey: null, playing: false });
    } finally {
      fetchQuery.mockRestore();
    }
  });

  it('uses the chapter-reciter query when auto-advancing to the next surah', async () => {
    const fetchQuery = jest.spyOn(queryClient, 'fetchQuery').mockResolvedValue([]);
    try {
      await usePlayer.getState().playChapter(2, chapterAyahs, undefined, {
        range: 'surah',
        prefs: prefs({ autoAdvance: true }),
      });
      main.emit({ positionMs: 1000 });
      main.emit({ positionMs: 2000 });
      await flush();
      main.emit({ positionMs: 2200 });
      main.emit({ positionMs: 3000 });
      await flush();

      expect(fetchQuery).toHaveBeenCalledTimes(1);
      expect(fetchQuery.mock.calls[0]?.[0].queryKey).toEqual(recitationQuery(97, 3, 'chapter').queryKey);
    } finally {
      fetchQuery.mockRestore();
    }
  });
});

describe('downloaded surahs', () => {
  const realLookup = useDownloads.getState().localAudio;
  afterEach(() => useDownloads.setState({ localAudio: realLookup }));

  it('plays an ayah from the phone when its surah is downloaded, and warms nothing it already has', async () => {
    useDownloads.setState({ localAudio: (url: string) => (url === 'u1' || url === 'u2' ? `file:///docs/${url}.mp3` : null) });
    await usePlayer.getState().playChapter(1, [a1, a2, a3]);
    expect(main.loads).toEqual(['file:///docs/u1.mp3']);
    expect(main.preloads).not.toContain('u2');
    expect(main.preloads).not.toContain('file:///docs/u2.mp3');

    await finish(main);
    expect(main.loads).toEqual(['file:///docs/u1.mp3', 'file:///docs/u2.mp3']);
    // The ayah after is not on the phone: it is buffered from the network as before.
    expect(main.preloads).toContain('u3');
  });

  it('never plays the English translation from the downloads', async () => {
    useDownloads.setState({ localAudio: (url: string) => `file:///docs/${url.split('/').at(-1)}` });
    await usePlayer.getState().playChapter(1, [a1, a2], undefined, { prefs: prefs({ translationAudio: true }) });
    await finish(main);
    expect(usePlayer.getState().phase).toBe('translation');
    expect(main.loads[0]).toBe('file:///docs/u1');
    expect(main.loads[1]).toMatch(/^https:\/\/.*\/001001\.mp3$/);
  });
});

