import { translationUrl } from '../translation';
import { usePlayback } from '../../state/playback';
import { useLearner } from '../../state/learner';
import { queryClient } from '../../api/queryClient';
import type { AudioEngine, EngineStatus } from '../engine';
import { usePlayer, setEngine } from '../player';
import type { AyahAudio } from '../../api/types';

jest.mock('../../haptics', () => ({ haptics: { warn: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

class Fake implements AudioEngine {
  loads: string[] = [];
  private cb: ((s: EngineStatus) => void) | null = null;
  async load(url: string) { this.loads.push(url); }
  play() {}
  pause() {}
  async seekTo() {}
  setRate() {}
  onStatus(cb: (s: EngineStatus) => void) { this.cb = cb; return () => { this.cb = null; }; }
  release() {}
  showOnLockScreen() {}
  hideFromLockScreen() {}
  emit(s: Partial<EngineStatus>) {
    this.cb?.({ positionMs: 0, playing: true, didJustFinish: false, error: null, ...s });
  }
}
const flush = async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); };
const a1: AyahAudio = { verseKey: '1:1', url: 'u1', segments: [{ position: 1, startMs: 0, endMs: 300 }] };
const a2: AyahAudio = { verseKey: '1:2', url: 'u2', segments: [] };

describe('translationUrl', () => {
  it('pads surah and ayah to three digits', () => {
    expect(translationUrl('2:255')).toBe('https://everyayah.com/data/English/Sahih_Intnl_Ibrahim_Walk_192kbps/002255.mp3');
    expect(translationUrl('1:1')).toMatch(/\/001001\.mp3$/);
  });
  it('rejects a bad key', () => {
    expect(translationUrl('x')).toBeNull();
  });
});

describe('translation audio in the player', () => {
  let main: Fake;
  const setOn = (translationAudio: boolean, repeatAyah: 1 | 2 = 1) => {
    // No learner: prefs come from the default, so use the override path.
    return { prefs: { repeatAyah, repeatRange: 1 as const, rate: 1, translationAudio } };
  };
  beforeEach(() => {
    main = new Fake();
    queryClient.clear();
    useLearner.setState({ learnerId: null });
    usePlayback.setState({ prefs: {} });
    setEngine(main, new Fake());
  });

  it('plays the English reading after the recitation, then moves on', async () => {
    await usePlayer.getState().playChapter(1, [a1, a2], undefined, setOn(true));
    main.emit({ positionMs: 0 });
    main.emit({ didJustFinish: true });
    await flush();
    expect(main.loads).toEqual(['u1', translationUrl('1:1')]);
    expect(usePlayer.getState().phase).toBe('translation');
    expect(usePlayer.getState().verseKey).toBe('1:1');
    expect(usePlayer.getState().word).toBeNull();
    main.emit({ positionMs: 0 });
    main.emit({ didJustFinish: true });
    await flush();
    expect(main.loads).toEqual(['u1', translationUrl('1:1'), 'u2']);
    expect(usePlayer.getState().phase).toBe('recitation');
  });

  it('plays nothing extra when it is off', async () => {
    await usePlayer.getState().playChapter(1, [a1, a2], undefined, setOn(false));
    main.emit({ positionMs: 0 });
    main.emit({ didJustFinish: true });
    await flush();
    expect(main.loads).toEqual(['u1', 'u2']);
  });

  it('speaks the translation only after the last repeat', async () => {
    await usePlayer.getState().playChapter(1, [a1, a2], undefined, setOn(true, 2));
    main.emit({ positionMs: 0 });
    main.emit({ didJustFinish: true });
    await flush();
    expect(main.loads).toEqual(['u1']);
    main.emit({ positionMs: 0 });
    main.emit({ didJustFinish: true });
    await flush();
    expect(main.loads).toEqual(['u1', translationUrl('1:1')]);
  });

  it('plays the English reading of the last ayah before ending', async () => {
    await usePlayer.getState().playChapter(1, [a1], undefined, setOn(true));
    main.emit({ positionMs: 0 });
    main.emit({ didJustFinish: true });
    await flush();
    main.emit({ positionMs: 0 });
    main.emit({ didJustFinish: true });
    await flush();
    expect(usePlayer.getState().verseKey).toBeNull();
    expect(usePlayer.getState().phase).toBe('recitation');
  });
});
