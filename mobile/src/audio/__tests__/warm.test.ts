import { usePlayback } from '../../state/playback';
import { useLearner } from '../../state/learner';
import { queryClient } from '../../api/queryClient';
import { api } from '../../api/client';
import { useReaderSettings } from '../../features/reader/readerSettings';
import type { AudioEngine, EngineStatus } from '../engine';
import { BISMILLAH_WAIT_MS, usePlayer, setEngine, warmChapterStart } from '../player';
import type { AyahAudio } from '../../api/types';

jest.mock('../bismillah', () => jest.requireActual('../bismillah'));
jest.mock('../../api/client', () => ({ api: jest.fn() }));
jest.mock('../../haptics', () => ({ haptics: { warn: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../alQuranCloudCache', () => ({
  cachedAlQuranCloudAudio: jest.fn(() => null),
  cacheAlQuranCloudAudio: jest.fn(async (url: string) => `file:///cache/${url.split('/').at(-1)}`),
}));
const mockSaveAhead = jest.fn((_url: string) => true);
jest.mock('../aheadFiles', () => ({
  ...jest.requireActual('../aheadFiles'),
  saveAhead: (url: string) => mockSaveAhead(url),
}));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const cloud = require('../alQuranCloudCache') as {
  cachedAlQuranCloudAudio: jest.Mock;
  cacheAlQuranCloudAudio: jest.Mock;
};

/** An engine that can buffer ahead, recording what it was asked to warm. */
class Fake implements AudioEngine {
  loads: string[] = [];
  warmed: string[] = [];
  large: string[] = [];
  private cb: ((s: EngineStatus) => void) | null = null;
  async load(url: string) { this.loads.push(url); }
  preload(url: string, opts?: { large?: boolean }) {
    this.warmed.push(url);
    if (opts?.large) this.large.push(url);
  }
  play() {}
  pause() {}
  async seekTo() {}
  setRate() {}
  onStatus(cb: (s: EngineStatus) => void) { this.cb = cb; return () => { this.cb = null; }; }
  release() {}
  letGos = 0;
  letGo() { this.letGos += 1; }
  showOnLockScreen() {}
  hideFromLockScreen() {}
  emit(s: Partial<EngineStatus>) {
    this.cb?.({ positionMs: 0, playing: true, didJustFinish: false, error: null, ...s });
  }
}
const flush = async () => { for (let i = 0; i < 8; i += 1) await Promise.resolve(); };

const bis: AyahAudio = { verseKey: '1:1', url: 'https://a.example/basmala.mp3', segments: [] };
const b1: AyahAudio = { verseKey: '2:1', url: 'https://a.example/b1.mp3', segments: [] };
const b2: AyahAudio = { verseKey: '2:2', url: 'https://a.example/b2.mp3', segments: [] };
const b3: AyahAudio = { verseKey: '2:3', url: 'https://a.example/b3.mp3', segments: [] };
const english = (n: number) =>
  `https://everyayah.com/data/English/Sahih_Intnl_Ibrahim_Walk_192kbps/00200${n}.mp3`;
const prefs = (over: Partial<{ repeatAyah: 1 | 2; translationAudio: boolean }> = {}) => ({
  prefs: { repeatAyah: 1 as const, repeatRange: 1 as const, rate: 1, translationAudio: false, ...over },
});

let main: Fake;
const finish = async () => {
  main.emit({ positionMs: 0 });
  main.emit({ didJustFinish: true });
  await flush();
};

beforeEach(() => {
  jest.clearAllMocks();
  cloud.cachedAlQuranCloudAudio.mockImplementation(() => null);
  usePlayer.getState().stop();
  main = new Fake();
  queryClient.clear();
  useLearner.setState({ learnerId: null });
  usePlayback.setState({ prefs: {} });
  useReaderSettings.setState({ reciterId: 7, reciterKind: 'ayah', reciterSource: 'qf' });
  setEngine(main, new Fake());
});

describe('warming what plays next', () => {
  beforeEach(() => {
    // No basmala in the way: these are about ayah-to-ayah steps.
    queryClient.setQueryData(['recitation', 7, 1], []);
  });

  it('gets the next ayah ready while this one plays', async () => {
    await usePlayer.getState().playChapter(2, [b1, b2, b3], '2:1', { range: 'surah' });
    expect(main.loads).toEqual([b1.url]);
    expect(main.warmed).toEqual([b2.url]);
    await finish();
    expect(main.loads).toEqual([b1.url, b2.url]);
    expect(main.warmed).toEqual([b2.url, b3.url]);
  });

  it('warms nothing after the last ayah of the range', async () => {
    await usePlayer.getState().playChapter(2, [b1, b2, b3], '2:3');
    expect(main.loads).toEqual([b3.url]);
    expect(main.warmed).toEqual([]);
  });

  it('warms nothing for a repeat of the same ayah, which only rewinds', async () => {
    await usePlayer.getState().playChapter(2, [b1, b2], undefined, prefs({ repeatAyah: 2 }));
    expect(main.warmed).toEqual([]);
  });

  it('gets the English reading ready when it follows the recitation', async () => {
    await usePlayer.getState().playChapter(2, [b1, b2], undefined, prefs({ translationAudio: true }));
    expect(main.warmed).toEqual([english(1)]);
    await finish();
    // The English reading plays; the next ayah is what follows it.
    expect(main.loads).toEqual([b1.url, english(1)]);
    expect(main.warmed).toEqual([english(1), b2.url]);
  });

  it('leaves a whole-surah file alone: the next ayah is already in it', async () => {
    const c1: AyahAudio = { verseKey: '2:1', url: 'https://a.example/surah.mp3', segments: [], startMs: 0, endMs: 4000 };
    const c2: AyahAudio = { verseKey: '2:2', url: 'https://a.example/surah.mp3', segments: [], startMs: 4500, endMs: 9000 };
    useReaderSettings.setState({ reciterId: 12, reciterKind: 'chapter', reciterSource: 'qf' });
    await usePlayer.getState().playChapter(2, [c1, c2]);
    expect(main.warmed).toEqual([]);
  });

  it('saves the next AlQuranCloud ayah to the phone instead of buffering it', async () => {
    const q1 = { verseKey: '2:1', url: 'https://cdn.islamic.network/quran/audio/128/ar.x/8.mp3', segments: [] };
    const q2 = { verseKey: '2:2', url: 'https://cdn.islamic.network/quran/audio/128/ar.x/9.mp3', segments: [] };
    useReaderSettings.setState({ reciterId: 'ar.x', reciterKind: 'ayah', reciterSource: 'alquranCloud' });
    await usePlayer.getState().playChapter(2, [q1, q2]);
    expect(main.loads).toEqual([q1.url]);
    expect(cloud.cacheAlQuranCloudAudio).toHaveBeenCalledWith(q2.url);
    expect(main.warmed).toEqual([]);
  });

  it('still plays on an engine that cannot buffer ahead', async () => {
    (main as { preload?: unknown }).preload = undefined;
    await usePlayer.getState().playChapter(2, [b1, b2]);
    expect(main.loads).toEqual([b1.url]);
    expect(usePlayer.getState().playing).toBe(true);
  });

  it('still plays when warming throws', async () => {
    main.preload = () => {
      throw new Error('no preload here');
    };
    await usePlayer.getState().playChapter(2, [b1, b2]);
    expect(usePlayer.getState().playing).toBe(true);
    expect(usePlayer.getState().loading).toBe(false);
  });
});

describe('the basmala at the start of a surah', () => {
  it('gets the first ayah ready while the basmala is recited', async () => {
    queryClient.setQueryData(['recitation', 7, 1], [bis]);
    await usePlayer.getState().playChapter(2, [b1, b2]);
    expect(main.loads).toEqual([bis.url]);
    expect(main.warmed).toEqual([b1.url]);
  });

  it('asks for nothing and waits for nothing when starting from a later ayah', async () => {
    jest.mocked(api).mockReturnValue(new Promise(() => undefined));
    await usePlayer.getState().playChapter(2, [b1, b2], '2:2');
    expect(main.loads).toEqual([b2.url]);
    expect(usePlayer.getState().playing).toBe(true);
  });

  it('plays it when the lookup answers quickly', async () => {
    jest.mocked(api).mockResolvedValue({
      audio_files: [{ verse_key: '1:1', url: bis.url, segments: [] }],
      pagination: { current_page: 1, next_page: null, total_pages: 1 },
    });
    await usePlayer.getState().playChapter(2, [b1, b2]);
    expect(main.loads).toEqual([bis.url]);
    expect(usePlayer.getState().phase).toBe('bismillah');
  });

  describe('when the lookup is slow', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('starts the surah without it after a short wait', async () => {
      jest.mocked(api).mockReturnValue(new Promise(() => undefined));
      const started = usePlayer.getState().playChapter(2, [b1, b2]);
      await flush();
      expect(main.loads).toEqual([]);
      jest.advanceTimersByTime(BISMILLAH_WAIT_MS);
      await started;
      expect(main.loads).toEqual([b1.url]);
      expect(usePlayer.getState().phase).toBe('recitation');
      expect(usePlayer.getState().playing).toBe(true);
    });

    it('does not start after a stop during the wait', async () => {
      jest.mocked(api).mockReturnValue(new Promise(() => undefined));
      const started = usePlayer.getState().playChapter(2, [b1, b2]);
      await flush();
      usePlayer.getState().stop();
      jest.advanceTimersByTime(BISMILLAH_WAIT_MS);
      await started;
      expect(main.loads).toEqual([]);
      expect(usePlayer.getState().verseKey).toBeNull();
    });
  });
});

describe('warmChapterStart', () => {
  it('gets the basmala and the first ayah ready before Play', () => {
    queryClient.setQueryData(['recitation', 7, 1], [bis]);
    warmChapterStart(2, [b1, b2]);
    expect(main.warmed).toEqual([bis.url, b1.url]);
    expect(main.loads).toEqual([]);
  });

  it('does it once for the same list', () => {
    queryClient.setQueryData(['recitation', 7, 1], [bis]);
    warmChapterStart(2, [b1, b2]);
    warmChapterStart(2, [b1, b2]);
    expect(main.warmed).toEqual([bis.url, b1.url]);
  });

  it('looks the basmala up ahead of time, so Play finds it known', async () => {
    jest.mocked(api).mockResolvedValue({
      audio_files: [{ verse_key: '1:1', url: bis.url, segments: [] }],
      pagination: { current_page: 1, next_page: null, total_pages: 1 },
    });
    warmChapterStart(2, [b1, b2]);
    await flush();
    await flush();
    expect(main.warmed).toEqual([b1.url, bis.url]);
    jest.mocked(api).mockClear();

    await usePlayer.getState().playChapter(2, [b1, b2]);
    expect(api).not.toHaveBeenCalled();
    expect(main.loads).toEqual([bis.url]);
  });

  it('has no basmala to warm for Al-Fatihah', () => {
    queryClient.setQueryData(['recitation', 7, 1], [bis]);
    warmChapterStart(1, [bis]);
    expect(main.warmed).toEqual([bis.url]);
  });

  it('marks a whole-surah file as large, for the engine to decide', () => {
    const c1: AyahAudio = { verseKey: '2:1', url: 'https://a.example/surah.mp3', segments: [], startMs: 0, endMs: 4000 };
    useReaderSettings.setState({ reciterId: 12, reciterKind: 'chapter', reciterSource: 'qf' });
    warmChapterStart(2, [c1]);
    expect(main.warmed).toEqual([c1.url]);
    expect(main.large).toEqual([c1.url]);
  });

  it('saves the first AlQuranCloud ayah to the phone', () => {
    const q1 = { verseKey: '2:1', url: 'https://cdn.islamic.network/quran/audio/128/ar.x/8.mp3', segments: [] };
    useReaderSettings.setState({ reciterId: 'ar.x', reciterKind: 'ayah', reciterSource: 'alquranCloud' });
    warmChapterStart(2, [q1]);
    expect(cloud.cacheAlQuranCloudAudio).toHaveBeenCalledWith(q1.url);
    expect(main.warmed).toEqual([]);
  });

  it('leaves things alone while something is being recited', async () => {
    queryClient.setQueryData(['recitation', 7, 1], []);
    await usePlayer.getState().playChapter(2, [b1, b2]);
    main.warmed = [];
    warmChapterStart(3, [{ verseKey: '3:1', url: 'https://a.example/c1.mp3', segments: [] }]);
    expect(main.warmed).toEqual([]);
  });

  it('does nothing for an empty list', () => {
    expect(() => warmChapterStart(2, [])).not.toThrow();
    expect(main.warmed).toEqual([]);
  });
});

describe('saving further ahead', () => {
  const saved = () => mockSaveAhead.mock.calls.map(([url]) => url);
  beforeEach(() => {
    queryClient.setQueryData(['recitation', 7, 1], []);
  });

  it('saves the next two ayat while this one plays, and no further than the range', async () => {
    await usePlayer.getState().playChapter(2, [b1, b2, b3], '2:1', { range: 'surah' });
    expect(saved()).toEqual([b2.url, b3.url]);
    mockSaveAhead.mockClear();
    await finish();
    expect(saved()).toEqual([b3.url]);
  });

  it('looks past the repeats of an ayah', async () => {
    await usePlayer.getState().playChapter(2, [b1, b2], undefined, prefs({ repeatAyah: 2 }));
    expect(saved()).toEqual([b2.url]);
  });

  it('leaves AlQuranCloud to its own cache', async () => {
    useReaderSettings.setState({ reciterSource: 'alquranCloud' });
    await usePlayer.getState().playChapter(2, [b1, b2, b3], '2:1', { range: 'surah' });
    expect(saved()).toEqual([]);
  });
});

describe('letting go of the audio session', () => {
  beforeEach(() => {
    queryClient.setQueryData(['recitation', 7, 1], []);
  });

  it('holds it from one ayah to the next and through a pause, and lets go at the end', async () => {
    await usePlayer.getState().playChapter(2, [b1, b2], '2:1', { range: 'surah' });
    await finish();
    usePlayer.getState().pause();
    usePlayer.getState().toggle();
    expect(main.letGos).toBe(0);
    await finish();
    expect(usePlayer.getState().playing).toBe(false);
    expect(main.letGos).toBe(1);
    // Play after the end starts the range again.
    usePlayer.getState().toggle();
    await flush();
    expect(main.loads).toEqual([b1.url, b2.url, b1.url]);
  });

  it('lets go when stopped, and when an ayah cannot be played', async () => {
    await usePlayer.getState().playChapter(2, [b1, b2]);
    usePlayer.getState().stop();
    expect(main.letGos).toBe(1);
    await usePlayer.getState().playChapter(2, [b1, b2]);
    main.emit({ error: 'gone', playing: false });
    await flush();
    expect(main.letGos).toBe(2);
  });

  it('keeps it while the next surah is fetched, and lets go if there is none', async () => {
    let answer: (list: AyahAudio[]) => void = () => undefined;
    const fetchQuery = jest.spyOn(queryClient, 'fetchQuery').mockReturnValue(new Promise((resolve) => { answer = resolve as typeof answer; }));
    try {
      await usePlayer.getState().playChapter(2, [b1], undefined, {
        range: 'surah',
        prefs: { ...prefs().prefs, autoAdvance: true },
      });
      await finish();
      expect(fetchQuery).toHaveBeenCalled();
      expect(main.letGos).toBe(0);
      answer([]);
      await flush();
      expect(main.letGos).toBe(1);
    } finally {
      fetchQuery.mockRestore();
    }
  });

  it('lets go of a tapped word when it ends, after the recitation is back', async () => {
    const word = new Fake();
    setEngine(main, word);
    await usePlayer.getState().playChapter(2, [b1, b2]);
    await usePlayer.getState().playWord('https://a.example/w.mp3');
    word.emit({ didJustFinish: true, playing: false });
    expect(word.letGos).toBe(1);
    expect(usePlayer.getState().playing).toBe(true);
    expect(main.letGos).toBe(0);
  });
});
