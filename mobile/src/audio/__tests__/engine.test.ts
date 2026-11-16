import type { EngineStatus } from '../engine';
import { createExpoEngine } from '../engine';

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

jest.mock('expo-audio', () => ({
  createAudioPlayer: jest.fn(() => mockPlayer),
  setAudioModeAsync: (...args: unknown[]) => mockSetAudioMode(...(args as [])),
}));

beforeEach(() => {
  jest.clearAllMocks();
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
