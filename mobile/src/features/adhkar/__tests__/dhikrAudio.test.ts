import { AccessibilityInfo } from 'react-native';
import type { AudioEngine, EngineStatus } from '../../../audio/engine';
import { usePlayer } from '../../../audio/player';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { saveDhikrAudio, savedDhikrAudio } from '../audioFiles';
import { setDhikrEngine, useDhikrAudio } from '../dhikrAudio';

jest.mock('../../../haptics', () => ({ haptics: { warn: jest.fn(), select: jest.fn() } }));
jest.mock('../audioFiles', () => ({ savedDhikrAudio: jest.fn(() => null), saveDhikrAudio: jest.fn(async (id: number) => `file:///d/${id}.mp3`) }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

type Fake = AudioEngine & { calls: string[]; emit: (s: Partial<EngineStatus>) => void };
const fake = (): Fake => {
  let listener: ((s: EngineStatus) => void) | null = null;
  const calls: string[] = [];
  return {
    calls,
    emit: (s) => listener?.({ positionMs: 0, playing: true, didJustFinish: false, error: null, ...s }),
    load: async (url) => void calls.push(`load ${url}`),
    play: () => void calls.push('play'),
    pause: () => void calls.push('pause'),
    seekTo: async () => undefined,
    setRate: () => undefined,
    onStatus: (cb) => {
      listener = cb;
      return () => {
        listener = null;
      };
    },
    release: () => void calls.push('release'),
    showOnLockScreen: () => undefined,
    hideFromLockScreen: () => undefined,
  };
};

const track = (id: number) => ({ id, url: `https://audio.example.org/hisn/${id}.mp3` });
const settle = () => new Promise((r) => setTimeout(r, 0));
const loads = (e: Fake) => e.calls.filter((c) => c.startsWith('load '));

let engine: Fake;
beforeEach(() => {
  jest.clearAllMocks();
  engine = fake();
  setDhikrEngine(engine);
  useDhikrAudio.getState().stop();
  useDhikrAudio.setState({ failed: null });
  engine.calls.length = 0;
});

it('streams a dhikr heard for the first time at once, saving it meanwhile, and stops it when asked again', async () => {
  useDhikrAudio.getState().toggle(track(75));
  expect(useDhikrAudio.getState()).toMatchObject({ current: 75, sounding: false });
  await settle();
  expect(engine.calls).toEqual(['pause', `load ${track(75).url}`, 'play']);
  expect(saveDhikrAudio).toHaveBeenCalledWith(75, track(75).url);
  expect(useDhikrAudio.getState()).toMatchObject({ current: 75, sounding: true, all: false });
  useDhikrAudio.getState().toggle(track(75));
  expect(useDhikrAudio.getState()).toMatchObject({ current: null, sounding: false });
});

it('plays a saved file without downloading', async () => {
  (savedDhikrAudio as jest.Mock).mockReturnValueOnce('file:///d/9.mp3');
  useDhikrAudio.getState().toggle(track(9));
  await settle();
  expect(saveDhikrAudio).not.toHaveBeenCalled();
  expect(loads(engine)).toEqual(['load file:///d/9.mp3']);
});

it('does not wait for the download: a slow save never holds the voice back', async () => {
  (saveDhikrAudio as jest.Mock).mockImplementationOnce(() => new Promise(() => undefined));
  useDhikrAudio.getState().toggle(track(4));
  await settle();
  expect(loads(engine)).toEqual([`load ${track(4).url}`]);
  expect(engine.calls).toContain('play');
});

it('a failed save is no failure: the stream plays on', async () => {
  (saveDhikrAudio as jest.Mock).mockRejectedValueOnce(new Error('disk full'));
  useDhikrAudio.getState().toggle(track(4));
  await settle();
  expect(loads(engine)).toEqual([`load ${track(4).url}`]);
  expect(useDhikrAudio.getState()).toMatchObject({ current: 4, failed: null });
});

it('pauses the Quran recitation: one voice at a time', async () => {
  const real = usePlayer.getState().pause;
  const pause = jest.fn();
  usePlayer.setState({ pause });
  useDhikrAudio.getState().toggle(track(1));
  expect(pause).toHaveBeenCalled();
  usePlayer.setState({ pause: real });
});

it('stops by itself at the end of a single dhikr', async () => {
  useDhikrAudio.getState().toggle(track(1));
  await settle();
  engine.emit({ didJustFinish: true, playing: false });
  expect(useDhikrAudio.getState().current).toBeNull();
});

it('reads a chapter through in order, fetching the next while one sounds, then stops', async () => {
  useDhikrAudio.getState().playAll([track(1), track(2), track(3)]);
  await settle();
  expect(useDhikrAudio.getState()).toMatchObject({ current: 1, all: true, sounding: true });
  expect(saveDhikrAudio).toHaveBeenCalledWith(2, track(2).url);
  engine.emit({ didJustFinish: true, playing: false });
  await settle();
  expect(useDhikrAudio.getState().current).toBe(2);
  engine.emit({ didJustFinish: true, playing: false });
  await settle();
  engine.emit({ didJustFinish: true, playing: false });
  await settle();
  expect(loads(engine)).toEqual([1, 2, 3].map((id) => `load ${track(id).url}`));
  expect(useDhikrAudio.getState()).toMatchObject({ current: null, all: false });
});

it('Play all asked again stops the reading', async () => {
  useDhikrAudio.getState().playAll([track(1), track(2)]);
  await settle();
  useDhikrAudio.getState().playAll([track(1), track(2)]);
  expect(useDhikrAudio.getState()).toMatchObject({ current: null, all: false });
  engine.emit({ didJustFinish: true, playing: false });
  await settle();
  expect(loads(engine)).toHaveLength(1);
});

it('a recording that fails says so, with a buzz and for a screen reader', async () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  useDhikrAudio.getState().playAll([track(1), track(2)]);
  await settle();
  engine.emit({ error: 'boom' });
  expect(useDhikrAudio.getState()).toMatchObject({ current: null, all: false, failed: 1 });
  expect(haptics.warn).toHaveBeenCalled();
  expect(announce).toHaveBeenCalledWith(copy.adhkar.audioError);
});

it('a dhikr chosen while another loads wins', async () => {
  useDhikrAudio.getState().toggle(track(1));
  useDhikrAudio.getState().toggle(track(2));
  await settle();
  expect(loads(engine).at(-1)).toBe(`load ${track(2).url}`);
  expect(useDhikrAudio.getState().current).toBe(2);
});

it('plays again when Listen is pressed after a recording ended', async () => {
  useDhikrAudio.getState().toggle(track(1));
  await settle();
  engine.emit({ didJustFinish: true, playing: false });
  expect(useDhikrAudio.getState().current).toBeNull();
  useDhikrAudio.getState().toggle(track(1));
  await settle();
  expect(loads(engine)).toHaveLength(2);
  expect(useDhikrAudio.getState()).toMatchObject({ current: 1, sounding: true });
});

describe('a recording that ends without saying so', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('still counts as finished once it stands still at its end', async () => {
    useDhikrAudio.getState().toggle(track(1));
    await jest.advanceTimersByTimeAsync(0);
    engine.emit({ playing: true, positionMs: 12000, durationMs: 13000 });
    engine.emit({ playing: false, positionMs: 13000, durationMs: 13000, busy: false });
    await jest.advanceTimersByTimeAsync(1000);
    expect(useDhikrAudio.getState().current).toBeNull();
    useDhikrAudio.getState().toggle(track(1));
    await jest.advanceTimersByTimeAsync(0);
    expect(loads(engine)).toHaveLength(2);
    expect(useDhikrAudio.getState().current).toBe(1);
  });

  it('is not confused with one that loads or buffers', async () => {
    useDhikrAudio.getState().toggle(track(1));
    await jest.advanceTimersByTimeAsync(0);
    engine.emit({ playing: false, busy: true });
    await jest.advanceTimersByTimeAsync(5000);
    engine.emit({ playing: true });
    engine.emit({ playing: false, busy: true });
    await jest.advanceTimersByTimeAsync(5000);
    expect(useDhikrAudio.getState().current).toBe(1);
  });
});
