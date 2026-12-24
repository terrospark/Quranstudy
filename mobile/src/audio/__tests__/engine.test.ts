import { Platform } from 'react-native';

import type { EngineStatus } from '../engine';
import { AHEAD_WAIT_MS, createExpoEngine, createReciteEngine, warmAudio } from '../engine';

const mockPlayer = {
  pause: jest.fn(),
  play: jest.fn(),
  replace: jest.fn(),
  seekTo: jest.fn(async () => undefined),
  setPlaybackRate: jest.fn(),
  addListener: jest.fn(() => ({ remove: jest.fn() })),
  remove: jest.fn(),
  setActiveForLockScreen: jest.fn(),
  updateLockScreenMetadata: jest.fn(),
  clearLockScreenControls: jest.fn(),
};
const mockSetAudioMode = jest.fn(async () => undefined);

const mockPreload = jest.fn(async (_source: { uri: string }) => undefined);
const mockClearPreloaded = jest.fn(async (_source: { uri: string }) => undefined);
let mockCanPreload = true;

jest.mock('expo-audio', () => ({
  createAudioPlayer: jest.fn(() => mockPlayer),
  setAudioModeAsync: (...args: unknown[]) => mockSetAudioMode(...(args as [])),
  // Absent in an app build older than the preload API.
  get preload() {
    return mockCanPreload ? mockPreload : undefined;
  },
  clearPreloadedSource: (source: { uri: string }) => mockClearPreloaded(source),
}));

// Off by default: files cannot be kept, so the engine streams and buffers.
const mockAhead = {
  saveAhead: jest.fn((_url: string) => false),
  savedAhead: jest.fn((_url: string): string | null => null),
  isSavingAhead: jest.fn((_url: string) => false),
  finishAhead: jest.fn(async (_url: string, _waitMs: number): Promise<string | null> => null),
  dropAhead: jest.fn((_url: string) => undefined),
};
jest.mock('../aheadFiles', () => ({
  saveAhead: (url: string) => mockAhead.saveAhead(url),
  savedAhead: (url: string) => mockAhead.savedAhead(url),
  isSavingAhead: (url: string) => mockAhead.isSavingAhead(url),
  finishAhead: (url: string, waitMs: number) => mockAhead.finishAhead(url, waitMs),
  dropAhead: (url: string) => mockAhead.dropAhead(url),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockAhead.saveAhead.mockReturnValue(false);
  mockAhead.savedAhead.mockReturnValue(null);
  mockAhead.isSavingAhead.mockReturnValue(false);
  mockAhead.finishAhead.mockResolvedValue(null);
});

describe('createExpoEngine', () => {
  it('sets the audio mode for background playback', () => {
    // A fresh module: the mode is set once per app run.
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      (require('../engine') as typeof import('../engine')).createExpoEngine();
    });
    expect(mockSetAudioMode).toHaveBeenCalledWith({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix',
    });
  });

  it('activates the lock screen once, then only updates its metadata', () => {
    const engine = createExpoEngine();
    engine.showOnLockScreen({ title: 'Al-Fatihah · Ayah 1', artist: 'Jariya' });
    expect(mockPlayer.setActiveForLockScreen).toHaveBeenCalledWith(
      true,
      { title: 'Al-Fatihah · Ayah 1', artist: 'Jariya' },
      { showSeekForward: false, showSeekBackward: false },
    );
    engine.showOnLockScreen({ title: 'Al-Fatihah · Ayah 2', artist: 'Jariya' });
    expect(mockPlayer.setActiveForLockScreen).toHaveBeenCalledTimes(1);
    expect(mockPlayer.updateLockScreenMetadata).toHaveBeenCalledWith({ title: 'Al-Fatihah · Ayah 2', artist: 'Jariya' });
  });

  it('clears the lock screen, and activates it again on the next show', () => {
    const engine = createExpoEngine();
    engine.showOnLockScreen({ title: 'a', artist: 'b' });
    engine.hideFromLockScreen();
    expect(mockPlayer.clearLockScreenControls).toHaveBeenCalledTimes(1);
    engine.showOnLockScreen({ title: 'c', artist: 'd' });
    expect(mockPlayer.setActiveForLockScreen).toHaveBeenCalledTimes(2);
    expect(mockPlayer.updateLockScreenMetadata).not.toHaveBeenCalled();
  });

  it('does not clear a lock screen it never showed', () => {
    createExpoEngine().hideFromLockScreen();
    expect(mockPlayer.clearLockScreenControls).not.toHaveBeenCalled();
  });

  it('marks statuses busy while loading or buffering', () => {
    const engine = createExpoEngine();
    const seen: EngineStatus[] = [];
    engine.onStatus((s) => seen.push(s));
    const listener = (mockPlayer.addListener.mock.calls[0] as unknown[])[1] as (s: object) => void;
    const base = { currentTime: 1.2, playing: false, didJustFinish: false, isLoaded: true, isBuffering: false };
    listener(base);
    listener({ ...base, isBuffering: true });
    listener({ ...base, isLoaded: false });
    expect(seen.map((s) => s.busy)).toEqual([false, true, true]);
    expect(seen[0]).toMatchObject({ positionMs: 1200, playing: false, error: null });
  });
});

describe('warmAudio', () => {
  const os = Platform.OS;
  afterEach(() => {
    mockCanPreload = true;
    Platform.OS = os;
  });

  it('starts buffering a remote file, once', () => {
    warmAudio('https://audio.example/w1.mp3');
    warmAudio('https://audio.example/w1.mp3');
    expect(mockPreload).toHaveBeenCalledTimes(1);
    expect(mockPreload).toHaveBeenCalledWith({ uri: 'https://audio.example/w1.mp3' });
  });

  it('leaves a file on the phone alone', () => {
    warmAudio('file:///cache/ayah.mp3');
    expect(mockPreload).not.toHaveBeenCalled();
  });

  it('does nothing in an app build without the preload API', () => {
    mockCanPreload = false;
    expect(() => warmAudio('https://audio.example/w2.mp3')).not.toThrow();
    expect(mockPreload).not.toHaveBeenCalled();
  });

  it('keeps at most two files warm, letting the oldest go', () => {
    warmAudio('https://audio.example/k1.mp3');
    warmAudio('https://audio.example/k2.mp3');
    warmAudio('https://audio.example/k3.mp3');
    expect(mockClearPreloaded).toHaveBeenCalledWith({ uri: 'https://audio.example/k1.mp3' });
    expect(mockClearPreloaded).not.toHaveBeenCalledWith({ uri: 'https://audio.example/k2.mp3' });
    expect(mockClearPreloaded).not.toHaveBeenCalledWith({ uri: 'https://audio.example/k3.mp3' });
  });

  it('frees a warmed file once the player has moved on from it', async () => {
    const engine = createExpoEngine();
    warmAudio('https://audio.example/m1.mp3');
    await engine.load('https://audio.example/m1.mp3');
    // Still the playing source: Android reads it from the warmed copy.
    expect(mockClearPreloaded).not.toHaveBeenCalledWith({ uri: 'https://audio.example/m1.mp3' });
    await engine.load('https://audio.example/m2.mp3');
    expect(mockClearPreloaded).toHaveBeenCalledWith({ uri: 'https://audio.example/m1.mp3' });
    // Used up, so it can be warmed again for a later pass.
    warmAudio('https://audio.example/m1.mp3');
    expect(mockPreload).toHaveBeenCalledTimes(2);
  });

  it('loads a warmed file from the network when its buffered copy cannot be handed over', async () => {
    const engine = createExpoEngine();
    warmAudio('https://audio.example/h1.mp3');
    // Expo Go on iOS throws when it hands a preloaded file to the player.
    mockPlayer.replace.mockImplementationOnce(() => {
      throw new Error('handover failed');
    });
    await expect(engine.load('https://audio.example/h1.mp3')).resolves.toBeUndefined();
    expect(mockPlayer.replace).toHaveBeenCalledTimes(2);
    expect(mockPlayer.replace).toHaveBeenLastCalledWith({ uri: 'https://audio.example/h1.mp3' });
  });

  it('tries again after a failed warm-up', async () => {
    mockPreload.mockRejectedValueOnce(new Error('offline'));
    warmAudio('https://audio.example/f1.mp3');
    await Promise.resolve();
    await Promise.resolve();
    warmAudio('https://audio.example/f1.mp3');
    expect(mockPreload).toHaveBeenCalledTimes(2);
  });

  it('warms a whole-surah file on iOS only: Android would hold all of it in memory', () => {
    Platform.OS = 'android';
    warmAudio('https://audio.example/surah-a.mp3', { large: true });
    expect(mockPreload).not.toHaveBeenCalled();
    Platform.OS = 'ios';
    warmAudio('https://audio.example/surah-a.mp3', { large: true });
    expect(mockPreload).toHaveBeenCalledTimes(1);
  });
});

describe('files saved ahead of their turn', () => {
  const url = 'https://audio.example/ahead.mp3';
  const file = 'file:///cache/ahead.mp3';

  it('saves an ayah file instead of buffering it, but never a whole surah', () => {
    mockAhead.saveAhead.mockReturnValue(true);
    warmAudio(url);
    expect(mockAhead.saveAhead).toHaveBeenCalledWith(url);
    expect(mockPreload).not.toHaveBeenCalled();
    mockAhead.saveAhead.mockClear();
    warmAudio('https://audio.example/surah.mp3', { large: true });
    expect(mockAhead.saveAhead).not.toHaveBeenCalled();
  });

  it('plays the saved copy, and streams what is not saved', async () => {
    const engine = createExpoEngine();
    mockAhead.savedAhead.mockReturnValueOnce(file);
    await engine.load(url);
    expect(mockPlayer.replace).toHaveBeenLastCalledWith({ uri: file });
    await engine.load('https://audio.example/other.mp3');
    expect(mockPlayer.replace).toHaveBeenLastCalledWith({ uri: 'https://audio.example/other.mp3' });
  });

  it('waits a moment for a file already on its way, then streams it', async () => {
    const engine = createExpoEngine();
    mockAhead.isSavingAhead.mockReturnValue(true);
    mockAhead.finishAhead.mockResolvedValueOnce(file).mockResolvedValueOnce(null);
    await engine.load(url);
    expect(mockAhead.finishAhead).toHaveBeenCalledWith(url, AHEAD_WAIT_MS);
    expect(mockPlayer.replace).toHaveBeenLastCalledWith({ uri: file });
    await engine.load(url);
    expect(mockPlayer.replace).toHaveBeenLastCalledWith({ uri: url });
  });

  it('gives way to a later load while it waits', async () => {
    const engine = createExpoEngine();
    let arrive: (uri: string) => void = () => undefined;
    mockAhead.isSavingAhead.mockReturnValueOnce(true);
    mockAhead.finishAhead.mockReturnValueOnce(new Promise((resolve) => { arrive = resolve; }));
    const first = engine.load(url);
    await engine.load('https://audio.example/later.mp3');
    arrive(file);
    await first;
    expect(mockPlayer.replace.mock.calls).toEqual([[{ uri: 'https://audio.example/later.mp3' }]]);
  });

  it('forgets a saved copy that would not play, so the next try streams it', async () => {
    const engine = createExpoEngine();
    mockAhead.savedAhead.mockReturnValueOnce(file);
    await engine.load(url);
    const listener = (mockPlayer.addListener.mock.calls as unknown as [string, (s: object) => void][])[0][1];
    listener({ currentTime: 0, duration: 0, playing: false, didJustFinish: false, error: 'unreadable', isLoaded: false, isBuffering: false });
    expect(mockAhead.dropAhead).toHaveBeenCalledWith(url);
  });
});

describe('holding the audio session', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createAudioPlayer } = require('expo-audio') as { createAudioPlayer: jest.Mock };
  const realOS = Platform.OS;
  const on = (os: string) => Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
  afterEach(() => on(realOS));

  it('is kept between ayat on iOS, where giving it up cuts into the next one, and not on Android', () => {
    on('ios');
    createReciteEngine();
    expect(createAudioPlayer).toHaveBeenLastCalledWith(null, expect.objectContaining({ keepAudioSessionActive: true }));
    on('android');
    createReciteEngine();
    expect(createAudioPlayer).toHaveBeenLastCalledWith(null, expect.objectContaining({ keepAudioSessionActive: false }));
  });

  it('is handed back by letGo, and the next load starts afresh with the same listeners', async () => {
    const engine = createExpoEngine({ keepSession: true });
    const heard = jest.fn();
    engine.onStatus(heard);
    engine.letGo?.();
    expect(mockPlayer.pause).toHaveBeenCalled();
    expect(mockPlayer.remove).toHaveBeenCalledTimes(1);
    engine.letGo?.();
    expect(mockPlayer.remove).toHaveBeenCalledTimes(1);
    createAudioPlayer.mockClear();
    await engine.load('https://audio.example/again.mp3');
    expect(createAudioPlayer).toHaveBeenCalledTimes(1);
    const calls = mockPlayer.addListener.mock.calls as unknown as [string, (s: object) => void][];
    calls[calls.length - 1][1]({ currentTime: 1, duration: 2, playing: true, didJustFinish: false, isLoaded: true, isBuffering: false });
    expect(heard).toHaveBeenCalledWith(expect.objectContaining({ positionMs: 1000, playing: true }));
  });

  it('leaves an engine that does not hold the session alone', () => {
    createExpoEngine().letGo?.();
    expect(mockPlayer.remove).not.toHaveBeenCalled();
  });
});
