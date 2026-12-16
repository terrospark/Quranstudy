import { Profiler, type ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { withTiming } from 'react-native-reanimated';
import {
  useActiveLearnerId,
  useChapters,
  useMarkDone,
  useRecitation,
  useReciters,
  useVerses,
  useDailyPortion,
} from '../../../api/queries';
import { queryClient } from '../../../api/queryClient';
import type { AyahAudio, Chapter, Me, Verse, Word } from '../../../api/types';
import type { AudioEngine, EngineStatus } from '../../../audio/engine';
import { setEngine, usePlayer } from '../../../audio/player';
import { usePlayback } from '../../../state/playback';
import { usePlayRange } from '../../../state/playRange';
import { resetSignedOutState } from '../../../state/reset';
import { useTips } from '../../../state/tips';
import { useThemeSettings } from '../../../theme/settings';
import { useA11y } from '../../../ui/a11y';
import { AyahActions } from '../AyahActions';
import { AudioPill } from '../AudioPill';
import { ReaderScreen } from '../ReaderScreen';
import { PlaybackSheet } from '../PlaybackSheet';
import { useReaderSettings } from '../readerSettings';
import { VerseTile } from '../VerseTile';
import { waitFor } from '../../../test-utils/waitFor';

jest.mock('../../river/useStartPortionHere', () => ({ useStartPortionHere: () => null }));
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return { __esModule: true, ...actual, default: actual.default, withTiming: jest.fn(actual.withTiming) };
});
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => false) },
  useFocusEffect: (callback: () => void | (() => void)) => require('react').useEffect(callback, [callback]),
}));
jest.mock('../../../haptics', () => ({
  haptics: { select: jest.fn(), tick: jest.fn(), warn: jest.fn() },
}));
// The reading timer has its own tests (readingtimer.test.tsx); here it stays quiet.
jest.mock('../../../api/reading', () => ({
  useLogReadingTime: () => ({ mutate: jest.fn() }),
  useReadingStats: () => ({ data: undefined }),
}));
jest.mock('../../../api/queries', () => ({
  useActiveLearnerId: jest.fn(),
  useChapters: jest.fn(),
  useJuzs: jest.fn(() => ({ data: [] })),
  useMarkDone: jest.fn(),
  useRecitation: jest.fn(),
  useReciters: jest.fn(),
  useVerses: jest.fn(),
  useVersesByPage: jest.fn(() => ({ data: undefined })),
  useDailyPortion: jest.fn(),
}));
jest.mock('../../../api/vocab', () => ({
  useKnownWords: () => ({ data: { lemmas: [] } }),
}));
jest.mock('../../../api/roots', () => ({
  useAyahRoots: () => ({ data: [] }),
  useWordRoot: () => ({ data: undefined, error: null, isPending: true, refetch: jest.fn() }),
  useWordGrammar: () => ({ data: undefined, error: null, isPending: true, refetch: jest.fn() }),
  useLemma: () => ({ data: undefined, error: null, isPending: true, refetch: jest.fn() }),
  isRootsUnavailable: () => false,
}));
jest.mock('../../../ui/a11y', () => ({
  useA11y: jest.fn(() => ({ reduceMotion: false, reduceTransparency: false })),
  useGlassOn: () => true,
  useIsActive: () => true,
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

class FakeEngine implements AudioEngine {
  loads: string[] = [];
  seeks: number[] = [];
  rates: number[] = [];
  private cb: ((s: EngineStatus) => void) | null = null;
  async load(url: string): Promise<void> {
    this.loads.push(url);
  }
  play(): void {}
  pause(): void {}
  async seekTo(ms: number): Promise<void> {
    this.seeks.push(ms);
  }
  setRate(rate: number): void {
    this.rates.push(rate);
  }
  onStatus(cb: (s: EngineStatus) => void): () => void {
    this.cb = cb;
    return () => {
      this.cb = null;
    };
  }
  release(): void {}
  showOnLockScreen(): void {}
  hideFromLockScreen(): void {}
  emit(s: Partial<EngineStatus>): void {
    this.cb?.({ positionMs: 0, playing: true, didJustFinish: false, error: null, ...s });
  }
}

const word = (key: string, position: number, text: string, gloss: string, charType = 'word'): Word => ({
  position,
  charType,
  textUthmani: text,
  textImlaei: text,
  textIndopak: text,
  translation: { text: gloss, languageName: 'english' },
  transliteration: { text: `tr-${gloss}`, languageName: 'english' },
  audioUrl: charType === 'word' ? `https://audio/${key}:${position}.mp3` : null,
  pageNumber: 1,
  lineNumber: 1,
  location: `${key}:${position}`,
});

const verse = (n: number, words: [string, string][]): Verse => {
  const key = `1:${n}`;
  return {
    id: n,
    verseKey: key,
    verseNumber: n,
    textUthmani: words.map((w) => w[0]).join(' '),
    pageNumber: 1,
    juzNumber: 1,
    words: [...words.map(([a, g], i) => word(key, i + 1, a, g)), word(key, words.length + 1, String(n), '', 'end')],
    translations: [{ resourceId: 20, text: `Translation ${n}`, resourceName: 'Sahih' }],
  };
};

const verses = [
  verse(1, [['بِسْمِ', 'In (the) name'], ['ٱللَّهِ', '(of) Allah']]),
  verse(2, [['ٱلْحَمْدُ', 'All praises'], ['لِلَّهِ', '(be) to Allah']]),
  verse(3, [['ٱلرَّحْمَـٰنِ', 'The Most Gracious']]),
];

const fatihah: Chapter = {
  id: 1,
  nameSimple: 'Al-Fatihah',
  nameArabic: 'الفاتحة',
  translatedName: 'The Opener',
  versesCount: 7,
  revelationPlace: 'makkah',
  firstPage: 1,
  bismillahPre: false,
};

const recitation: AyahAudio[] = verses.map((v) => ({ verseKey: v.verseKey, url: `u${v.verseNumber}`, segments: [] }));
const me = { account: null, learners: [{ id: 'L1', kind: 'self' }], consent: {}, email: null } as unknown as Me;

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const wrap = (el: ReactElement) => <SafeAreaProvider initialMetrics={{ frame, insets }}>{el}</SafeAreaProvider>;
const noop = () => undefined;

/** A chip row's group (a container, not one accessibility element, so found by its label). */
function radiogroup(name: string) {
  // The playback sheet's primary button shares the label "Play", so pick the group by its role.
  const found = screen.getAllByLabelText(name).filter((g) => g.props.accessibilityRole === 'radiogroup');
  expect(found).toHaveLength(1);
  return found[0];
}

let engine: FakeEngine;

/** Syncs the engine to the fresh ayah, then reports it finished. */
async function finish() {
  await act(async () => {
    engine.emit({ positionMs: 0 });
    engine.emit({ didJustFinish: true });
  });
  await act(async () => undefined);
}

beforeEach(() => {
  jest.clearAllMocks();
  // The first-use guide is modal; these tests are about the reader under it.
  useTips.setState({ seen: ['reader'] });
  engine = new FakeEngine();
  setEngine(engine, new FakeEngine());
  queryClient.setQueryData(['me'], me);
  usePlayback.setState({ prefs: {} });
  usePlayRange.getState().reset();
  // The sheet is opened from the reader of chapter 1.
  usePlayRange.getState().enterChapter(1);
  useThemeSettings.setState({ family: 'noor', appearance: 'light', reduceGlass: false });
  useReaderSettings.setState({ fontScale: 1, showTranslation: true, reciterId: 7, reciterKind: 'ayah', translationId: 20 });
  (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
  (useChapters as jest.Mock).mockReturnValue({ data: [fatihah], isLoading: false, error: null, refetch: jest.fn() });
  (useVerses as jest.Mock).mockReturnValue({ data: verses, isLoading: false, error: null, refetch: jest.fn() });
  (useDailyPortion as jest.Mock).mockReturnValue({ data: undefined });
  (useMarkDone as jest.Mock).mockReturnValue({ mutate: jest.fn() });
  (useRecitation as jest.Mock).mockReturnValue({ data: recitation, error: null, refetch: jest.fn() });
  (useReciters as jest.Mock).mockReturnValue({
    data: [{ id: 7, name: 'Mishari Rashid al-`Afasy', style: null, kind: 'ayah', source: 'qf' }],
    isLoading: false,
    error: null,
    refetch: jest.fn(),
  });
});

afterEach(() => {
  usePlayer.getState().stop();
  queryClient.clear();
});

describe('playback quick choices', () => {
  it('sheet sets repeat each ayah to 3 and the player uses it', async () => {
    await act(async () => usePlayer.getState().playChapter(1, recitation));
    await finish();
    expect(usePlayer.getState().verseKey).toBe('1:2');
    expect(engine.loads).toEqual(['u1', 'u2']);

    await render(wrap(<PlaybackSheet />));
    const group = radiogroup('Repeat each ayah');
    const options = within(group).getAllByRole('radio');
    expect(options.map((o) => within(o).getByText(/×$/).props.children)).toEqual(['1×', '2×', '3×', '5×']);
    expect(within(group).getByRole('radio', { name: '1×' }).props.accessibilityState).toMatchObject({ selected: true });
    for (const o of options) expect(StyleSheet.flatten(o.props.style).minHeight).toBeGreaterThanOrEqual(44);

    await fireEvent.press(within(group).getByRole('radio', { name: '3×' }));
    expect(usePlayback.getState().prefsFor('L1').repeatAyah).toBe(3);
    expect(within(group).getByRole('radio', { name: '3×' }).props.accessibilityState).toMatchObject({ selected: true });
    // Restarts from the current ayah, keeping the whole-surah range.
    await waitFor(() => expect(engine.loads).toEqual(['u1', 'u2', 'u2']));
    expect(usePlayer.getState()).toMatchObject({
      verseKey: '1:2',
      range: { first: 0, last: 2 },
      cursor: { index: 1, ayahRep: 1, rangeRep: 1 },
    });

    // The same choice again changes nothing.
    await fireEvent.press(within(group).getByRole('radio', { name: '3×' }));
    expect(engine.loads).toEqual(['u1', 'u2', 'u2']);

    // The player repeats 1:2 three times, then moves on.
    await finish();
    expect(usePlayer.getState().cursor).toMatchObject({ index: 1, ayahRep: 2 });
    await finish();
    expect(usePlayer.getState().cursor).toMatchObject({ index: 1, ayahRep: 3 });
    expect(engine.seeks).toEqual([0, 0]);
    await finish();
    expect(engine.loads).toEqual(['u1', 'u2', 'u2', 'u3']);
  });

  it('the Play row restarts from the current ayah with the chosen range', async () => {
    await act(async () => usePlayer.getState().playChapter(1, recitation));
    await finish();
    await render(wrap(<PlaybackSheet />));
    const play = radiogroup('Play');
    expect(within(play).getByRole('radio', { name: 'Whole surah' }).props.accessibilityState).toMatchObject({ selected: true });
    await fireEvent.press(within(play).getByRole('radio', { name: 'This ayah' }));
    await waitFor(() => expect(usePlayer.getState().range).toEqual({ first: 1, last: 1 }));
    expect(usePlayer.getState().verseKey).toBe('1:2');
    // Not persisted: prefs carry no range.
    expect(usePlayback.getState().prefsFor('L1')).not.toHaveProperty('range');

    const range = radiogroup('Repeat the range');
    expect(within(range).getAllByRole('radio').map((o) => within(o).getByText(/×$/).props.children)).toEqual(['1×', '2×', '3×']);
    const loads = engine.loads.length;
    await fireEvent.press(within(range).getByRole('radio', { name: '2×' }));
    expect(usePlayback.getState().prefsFor('L1').repeatRange).toBe(2);
    // A repeat change restarts from the current ayah, keeping the chosen range.
    await waitFor(() => expect(engine.loads.length).toBe(loads + 1));
    expect(engine.loads.at(-1)).toBe('u2');
    expect(usePlayer.getState().range).toEqual({ first: 1, last: 1 });
  });

  it('paused on ayah 5, "This ayah" then Play: the recitation ends after that ayah', async () => {
    const seven: AyahAudio[] = Array.from({ length: 7 }, (_, i) => ({ verseKey: `1:${i + 1}`, url: `u${i + 1}`, segments: [] }));
    (useRecitation as jest.Mock).mockReturnValue({ data: seven, error: null, refetch: jest.fn() });
    await act(async () => usePlayer.getState().playChapter(1, seven, '1:5', { range: 'surah' }));
    await act(async () => usePlayer.getState().toggle());
    expect(usePlayer.getState()).toMatchObject({ playing: false, verseKey: '1:5' });

    await render(wrap(<PlaybackSheet />));
    await fireEvent.press(within(radiogroup('Play')).getByRole('radio', { name: 'This ayah' }));
    // Nothing starts while paused.
    expect(usePlayer.getState().playing).toBe(false);
    expect(usePlayer.getState().range).toEqual({ first: 4, last: 4 });
    // A repeat change while paused keeps the chosen range.
    await fireEvent.press(within(radiogroup('Repeat each ayah')).getByRole('radio', { name: '2×' }));
    expect(usePlayer.getState()).toMatchObject({ playing: false, range: { first: 4, last: 4 } });
    await screen.unmount();

    await render(wrap(<AudioPill chapter={1} visibleVerse={() => 5} />));
    await fireEvent.press(screen.getByRole('button', { name: 'Play' }));
    // Resumes the paused ayah in place (no reload), plays it twice, then stops.
    expect(usePlayer.getState()).toMatchObject({ playing: true, verseKey: '1:5' });
    await finish();
    expect(usePlayer.getState()).toMatchObject({ playing: true, verseKey: '1:5', cursor: { index: 4, ayahRep: 2 } });
    await finish();
    expect(engine.loads).toEqual(['u5']);
    expect(usePlayer.getState()).toMatchObject({ playing: false, verseKey: null });
  });

  it('changing speed while playing calls setRate live and loads nothing new', async () => {
    await act(async () => usePlayer.getState().playChapter(1, recitation));
    await finish();
    await render(wrap(<PlaybackSheet />));
    const loads = [...engine.loads];
    const seeks = [...engine.seeks];
    await fireEvent.press(within(radiogroup('Speed')).getByRole('radio', { name: '1.25×' }));
    expect(usePlayback.getState().prefsFor('L1').rate).toBe(1.25);
    expect(engine.rates.at(-1)).toBe(1.25);
    await act(async () => undefined);
    expect(engine.loads).toEqual(loads);
    expect(engine.seeks).toEqual(seeks);
    expect(usePlayer.getState()).toMatchObject({ verseKey: '1:2', playing: true, cursor: { index: 1, ayahRep: 1 } });
  });

  it('a Play choice made while idle sticks for the next Play from the pill', async () => {
    const sheet = await render(wrap(<PlaybackSheet />));
    await fireEvent.press(within(radiogroup('Play')).getByRole('radio', { name: 'This ayah' }));
    expect(engine.loads).toEqual([]);
    await sheet.unmount();

    // The sheet shows the choice again when reopened.
    await render(wrap(<PlaybackSheet />));
    expect(within(radiogroup('Play')).getByRole('radio', { name: 'This ayah' }).props.accessibilityState).toMatchObject({ selected: true });
    await screen.unmount();

    await render(wrap(<AudioPill chapter={1} visibleVerse={() => 2} />));
    await fireEvent.press(screen.getByRole('button', { name: 'Play' }));
    await waitFor(() => expect(engine.loads).toEqual(['u2']));
    expect(usePlayer.getState().range).toEqual({ first: 1, last: 1 });
    await finish();
    // Only that ayah played.
    expect(engine.loads).toEqual(['u2']);
    expect(usePlayer.getState()).toMatchObject({ playing: false, verseKey: null });
  });

  it('the Tafsir item opens the tafsir sheet for that ayah', async () => {
    const { router } = jest.requireMock('expo-router') as { router: { push: jest.Mock } };
    router.push.mockClear();
    await render(wrap(<AyahActions verseKey="1:2" />));
    // The Playground is left out of the MVP.
    expect(screen.queryByText('Practice Ayah in Playground')).toBeNull();
    await fireEvent.press(screen.getByText('Tafsir'));
    expect(router.push).toHaveBeenCalledWith('/reader/tafsir?key=1:2');
  });

  it('only the pill uses the choice: "Play from here" still plays on through the surah', async () => {
    usePlayRange.getState().choose('ayah');
    await render(wrap(<AyahActions verseKey="1:2" />));
    await fireEvent.press(screen.getByText('Play from here'));
    await waitFor(() => expect(engine.loads).toEqual(['u2']));
    expect(usePlayer.getState().range).toEqual({ first: 1, last: 2 });
    await finish();
    expect(engine.loads).toEqual(['u2', 'u3']);
    // A start without a range keeps the old default.
    await act(async () => usePlayer.getState().playChapter(1, recitation));
    expect(usePlayer.getState().range).toEqual({ first: 0, last: 2 });
  });

  it('the choice resets on a new chapter and on sign-out', async () => {
    usePlayRange.getState().choose('ayah');
    usePlayRange.getState().enterChapter(1);
    expect(usePlayRange.getState().range).toBe('ayah');
    usePlayRange.getState().enterChapter(2);
    expect(usePlayRange.getState().range).toBeNull();
    usePlayRange.getState().enterChapter(1);
    usePlayRange.getState().choose('from');
    resetSignedOutState();
    expect(usePlayRange.getState()).toMatchObject({ chapter: null, range: null });
  });

  it('the pill falls back to the ayah the reader opened at, then to the first ayah', async () => {
    usePlayRange.getState().choose('ayah');
    await render(wrap(<ReaderScreen chapter={1} initialVerse={3} />));
    // No viewable items reported yet.
    await fireEvent.press(screen.getByRole('button', { name: 'Play recitation' }));
    await waitFor(() => expect(engine.loads).toEqual(['u3']));
    expect(usePlayer.getState().range).toEqual({ first: 2, last: 2 });
    await screen.unmount();
    usePlayer.getState().stop();

    usePlayRange.getState().choose('ayah');
    await render(wrap(<AudioPill chapter={1} visibleVerse={() => null} />));
    await fireEvent.press(screen.getByRole('button', { name: 'Play' }));
    await waitFor(() => expect(engine.loads).toEqual(['u3', 'u1']));
    expect(usePlayer.getState().range).toEqual({ first: 0, last: 0 });
  });

  it('the sheet shows the whole surah while another surah plays, and ignores Play taps without a reader', async () => {
    await act(async () => usePlayer.getState().playChapter(2, recitation.map((a) => ({ ...a, verseKey: a.verseKey.replace('1:', '2:') })), '2:2', { range: 'ayah' }));
    await render(wrap(<PlaybackSheet />));
    expect(within(radiogroup('Play')).getByRole('radio', { name: 'Whole surah' }).props.accessibilityState).toMatchObject({ selected: true });
    expect(within(radiogroup('Play')).getByRole('radio', { name: 'Whole surah' }).props.accessibilityHint).toBe('Play');
    await screen.unmount();

    usePlayRange.getState().reset();
    await render(wrap(<PlaybackSheet />));
    await fireEvent.press(within(radiogroup('Play')).getByRole('radio', { name: 'This ayah' }));
    expect(usePlayRange.getState().range).toBeNull();
  });

  it('the reader screen claims its chapter for the choice', async () => {
    usePlayRange.getState().enterChapter(2);
    usePlayRange.getState().choose('ayah');
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(usePlayRange.getState()).toMatchObject({ chapter: 1, range: null });
  });

  it('saves a choice without starting playback when nothing is playing', async () => {
    await render(wrap(<PlaybackSheet />));
    await fireEvent.press(within(radiogroup('Repeat each ayah')).getByRole('radio', { name: '2×' }));
    expect(usePlayback.getState().prefsFor('L1').repeatAyah).toBe(2);
    expect(engine.loads).toEqual([]);
    expect(usePlayer.getState().chapter).toBeNull();
  });

  it('speed row hidden when the engine cannot set rate', async () => {
    await render(wrap(<PlaybackSheet />));
    expect(radiogroup('Speed')).toBeTruthy();
    expect(
      within(radiogroup('Speed'))
        .getAllByRole('radio')
        .map((o) => within(o).getByText(/×$/).props.children),
    ).toEqual(['0.5×', '0.75×', '1×', '1.25×', '1.5×', '2×']);
    await act(async () => usePlayer.setState({ canSetRate: false }));
    expect(screen.queryByLabelText('Speed')).toBeNull();
    expect(screen.queryByText('Speed')).toBeNull();
  });
});

describe('repeat ring', () => {
  it('playing tile shows "2 of 3" with the repeat ring; Quran text has no animated style', async () => {
    usePlayback.getState().setPrefs('L1', { repeatAyah: 3 });
    usePlayer.setState({ chapter: 1, verseKey: '1:1', playing: true, cursor: { index: 0, ayahRep: 2, rangeRep: 1 } });
    await render(wrap(<ReaderScreen chapter={1} />));
    expect(screen.getByText('2 of 3')).toBeTruthy();
    expect(screen.getByLabelText('Ayah 1, repeat 2 of 3')).toBeTruthy();
    expect(screen.getByTestId('repeat-ring-1:1')).toBeTruthy();
    expect(screen.queryByTestId('repeat-ring-1:2')).toBeNull();
    expect(screen.queryAllByText(/ of 3$/)).toHaveLength(1);

    for (const text of ['بِسْمِ', 'ٱللَّهِ', 'ٱلْحَمْدُ']) {
      const node = screen.getByText(text);
      const style = StyleSheet.flatten(node.props.style);
      expect(style.transitionProperty).toBeUndefined();
      expect(style.opacity).toBeUndefined();
      expect(style.transform).toBeUndefined();
      expect(node.props.animatedProps).toBeUndefined();
    }
  });

  it('shows no ring without repeats, and fills it directly under Reduce Motion', async () => {
    usePlayer.setState({ chapter: 1, verseKey: '1:1', playing: true, cursor: { index: 0, ayahRep: 1, rangeRep: 1 } });
    await render(wrap(<VerseTile verse={verses[0]} dailyPortion="none" fadeMs={0} onMarkDone={noop} learnerId="L1" />));
    expect(screen.queryByTestId('repeat-ring-1:1')).toBeNull();
    expect(screen.queryByText(/ of /)).toBeNull();

    (useA11y as jest.Mock).mockReturnValue({ reduceMotion: true, reduceTransparency: false });
    try {
      await act(async () => usePlayback.getState().setPrefs('L1', { repeatAyah: 2 }));
      await act(async () => usePlayer.setState({ cursor: { index: 0, ayahRep: 2, rangeRep: 1 } }));
      expect(screen.getByText('2 of 2')).toBeTruthy();
      expect(withTiming).not.toHaveBeenCalled();
    } finally {
      (useA11y as jest.Mock).mockReturnValue({ reduceMotion: false, reduceTransparency: false });
    }
  });

  it('a repeat step re-renders only the playing tile', async () => {
    usePlayback.getState().setPrefs('L1', { repeatAyah: 3 });
    usePlayer.setState({ chapter: 1, verseKey: '1:2', playing: true, cursor: { index: 1, ayahRep: 1, rangeRep: 1 } });
    const renders: Record<string, number> = {};
    const count = (id: string) => {
      renders[id] = (renders[id] ?? 0) + 1;
    };
    await render(
      wrap(
        <>
          {verses.map((v) => (
            <Profiler key={v.verseKey} id={v.verseKey} onRender={count}>
              <VerseTile verse={v} dailyPortion="none" fadeMs={600} onMarkDone={noop} learnerId="L1" />
            </Profiler>
          ))}
        </>,
      ),
    );
    const before = { ...renders };
    await act(async () => usePlayer.setState({ cursor: { index: 1, ayahRep: 2, rangeRep: 1 } }));
    expect(screen.getByText('2 of 3')).toBeTruthy();
    expect(renders['1:2']).toBeGreaterThan(before['1:2']);
    expect(renders['1:1']).toBe(before['1:1']);
    expect(renders['1:3']).toBe(before['1:3']);
  });

  it('with "Dim other ayahs while playing" on, only the recited ayah stays at full strength', async () => {
    const faded = (key: string) => StyleSheet.flatten(screen.getByTestId(`tile-${key}`).props.style).opacity === 0.38;
    usePlayer.setState({ chapter: 1, verseKey: '1:2', playing: true, cursor: { index: 1, ayahRep: 1, rangeRep: 1 } });
    await render(
      wrap(
        <>
          {verses.map((v) => (
            <VerseTile key={v.verseKey} verse={v} dailyPortion="none" fadeMs={0} onMarkDone={noop} learnerId="L1" />
          ))}
        </>,
      ),
    );
    // Off by default: the page is left as it is.
    expect(faded('1:1')).toBe(false);
    await act(async () => useReaderSettings.setState({ dimWhilePlaying: true }));
    expect(faded('1:1')).toBe(true);
    expect(faded('1:2')).toBe(false);
    expect(faded('1:3')).toBe(true);
    // A pause brings the whole page back.
    await act(async () => usePlayer.setState({ playing: false }));
    expect(faded('1:1')).toBe(false);
    useReaderSettings.setState({ dimWhilePlaying: false });
  });
});

describe('progress line', () => {
  it('mini player and pill show a progress line at index/total', async () => {
    usePlayer.setState({ chapter: 1, verseKey: '1:2', playing: true, cursor: { index: 1, ayahRep: 1, rangeRep: 1 } });
    await render(wrap(<AudioPill chapter={1} visibleVerse={() => 1} />));
    const bar = screen.getByRole('progressbar');
    expect(bar.props.accessibilityValue).toEqual({ min: 0, max: 100, now: 67 });
    const track = StyleSheet.flatten(bar.props.style);
    expect(track.height).toBe(3);

    // Moves with the cursor, animated over 250 ms.
    await act(async () => usePlayer.setState({ verseKey: '1:3', cursor: { index: 2, ayahRep: 1, rangeRep: 1 } }));
    expect(screen.getByRole('progressbar').props.accessibilityValue).toEqual({ min: 0, max: 100, now: 100 });
    expect(withTiming).toHaveBeenCalledWith(1, { duration: 250 });

    // Another surah playing: this pill's line stays, empty.
    await act(async () => usePlayer.setState({ chapter: 2, verseKey: '2:3' }));
    expect(screen.getByRole('progressbar').props.accessibilityValue).toEqual({ min: 0, max: 100, now: 0 });
  });
});
