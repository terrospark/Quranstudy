import { translationUrl } from '../translation';
import { usePlayback } from '../../state/playback';
import { useLearner } from '../../state/learner';
import { queryClient } from '../../api/queryClient';
import type { AudioEngine, EngineStatus } from '../engine';
import { usePlayer, setEngine } from '../player';
import type { AyahAudio } from '../../api/types';

jest.mock('../bismillah', () => jest.requireActual('../bismillah'));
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

describe('recited Bismillah', () => {
  let main: Fake;
  const bis: AyahAudio = { verseKey: '1:1', url: 'basmala', segments: [] };
  const b1: AyahAudio = { verseKey: '2:1', url: 'b1', segments: [] };
  const b2: AyahAudio = { verseKey: '2:2', url: 'b2', segments: [] };
  beforeEach(() => {
    main = new Fake();
    queryClient.clear();
    queryClient.setQueryData(['recitation', 7, 1], [bis]);
    useLearner.setState({ learnerId: null });
    usePlayback.setState({ prefs: {} });
    setEngine(main, new Fake());
  });
  const finish = async () => {
    main.emit({ positionMs: 0 });
    main.emit({ didJustFinish: true });
    await flush();
  };

  it('plays the basmala before the first ayah of a surah', async () => {
    await usePlayer.getState().playChapter(2, [b1, b2]);
    expect(main.loads).toEqual(['basmala']);
    expect(usePlayer.getState().phase).toBe('bismillah');
    await finish();
    expect(main.loads).toEqual(['basmala', 'b1']);
    expect(usePlayer.getState().phase).toBe('recitation');
    await finish();
    expect(main.loads).toEqual(['basmala', 'b1', 'b2']);
  });

  it('keeps every word unlit while the basmala is recited', async () => {
    const seg: AyahAudio = { ...b1, segments: [{ position: 1, startMs: 0, endMs: 500 }] } as AyahAudio;
    await usePlayer.getState().playChapter(2, [seg, b2]);
    main.emit({ positionMs: 100 });
    expect(usePlayer.getState().phase).toBe('bismillah');
    expect(usePlayer.getState().word).toBeNull();
    await finish();
    main.emit({ positionMs: 100 });
    expect(usePlayer.getState().word).toBe(1);
  });

  it('does not play it for Al-Fatihah or At-Tawbah', async () => {
    await usePlayer.getState().playChapter(1, [{ ...bis }]);
    expect(main.loads).toEqual(['basmala']);
    expect(usePlayer.getState().phase).toBe('recitation');
    await usePlayer.getState().playChapter(9, [{ verseKey: '9:1', url: 't1', segments: [] }]);
    expect(main.loads.at(-1)).toBe('t1');
  });

  it('does not play it when starting from a later ayah', async () => {
    await usePlayer.getState().playChapter(2, [b1, b2], '2:2');
    expect(main.loads).toEqual(['b2']);
  });
});
