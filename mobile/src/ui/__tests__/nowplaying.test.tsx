import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { getAnimatedStyle, withSpring, withTiming } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router, usePathname } from 'expo-router';
import { useChapters, useRecitation } from '../../api/queries';
import type { AudioEngine, EngineStatus } from '../../audio/engine';
import { setEngine, usePlayer } from '../../audio/player';
import { useTabBar } from '../../state/tabBar';
import { useA11y } from '../a11y';
import { barRow, BAR_FLOAT } from '../sand/tabBarLayout';
import { NowPlaying, nowPlayingVisible, useNowPlayingInset } from '../NowPlaying';

jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return {
    __esModule: true,
    ...actual,
    default: actual.default,
    withTiming: jest.fn(actual.withTiming),
    withSpring: jest.fn(actual.withSpring),
  };
});
jest.mock('../a11y', () => ({
  useA11y: jest.fn(() => ({ reduceMotion: false, reduceTransparency: false })),
  useGlassOn: () => true,
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, usePathname: jest.fn(() => '/today') }));
jest.mock('../../api/queries', () => ({ useChapters: jest.fn(), useRecitation: jest.fn() }));
jest.mock('../../haptics', () => ({ haptics: { warn: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 34, left: 0, right: 0 };
const wrap = (el: React.ReactElement) => <SafeAreaProvider initialMetrics={{ frame, insets }}>{el}</SafeAreaProvider>;

class FakeEngine implements AudioEngine {
  loads: string[] = [];
  private cb: ((s: EngineStatus) => void) | null = null;
  async load(url: string): Promise<void> {
    this.loads.push(url);
  }
  play(): void {}
  pause(): void {}
  async seekTo(): Promise<void> {}
  setRate(): void {}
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

const baqarah = {
  id: 2,
  nameSimple: 'Al-Baqarah',
  nameArabic: 'البقرة',
  translatedName: 'The Cow',
  versesCount: 286,
  revelationPlace: 'madinah',
  firstPage: 2,
  bismillahPre: true,
};

// The package types the web stub (no arguments); under Jest the native helper reads the live animated style.
const animatedStyle = getAnimatedStyle as unknown as (c: unknown) => { bottom?: number };
const bottomOf = () => animatedStyle(screen.getByTestId('now-playing')).bottom as number;

const actions = { toggle: jest.fn(), stop: jest.fn() };
const real = { toggle: usePlayer.getState().toggle, stop: usePlayer.getState().stop };

beforeEach(() => {
  jest.clearAllMocks();
  usePlayer.setState(real);
  setEngine(new FakeEngine(), new FakeEngine());
  useTabBar.setState({ tucked: false, anchor: 0 });
  (usePathname as jest.Mock).mockReturnValue('/today');
  (useChapters as jest.Mock).mockReturnValue({ data: [baqarah], error: null });
  (useRecitation as jest.Mock).mockReturnValue({ data: undefined, error: null });
});

describe('nowPlayingVisible', () => {
  it('is false with no chapter', () => {
    expect(nowPlayingVisible({ chapter: null }, '/today')).toBe(false);
  });

  it('is false on the reader of the playing chapter', () => {
    expect(nowPlayingVisible({ chapter: 2 }, '/reader/2')).toBe(false);
  });

  it('is true on a tab or on another surah’s reader', () => {
    expect(nowPlayingVisible({ chapter: 2 }, '/today')).toBe(true);
    expect(nowPlayingVisible({ chapter: 2 }, '/reader/3')).toBe(true);
    expect(nowPlayingVisible({ chapter: 2 }, '/reader/22')).toBe(true);
  });
});

describe('NowPlaying', () => {
  it('renders nothing when nothing is loaded', async () => {
    await render(wrap(<NowPlaying reciterId={7} />));
    expect(screen.queryByTestId('now-playing')).toBeNull();
  });

  it('shows the surah and ayah with pause and stop', async () => {
    usePlayer.setState({ chapter: 2, verseKey: '2:5', playing: true, ...actions });
    await render(wrap(<NowPlaying reciterId={7} />));
    expect(screen.getByText('Al-Baqarah')).toBeTruthy();
    expect(screen.getByText('Ayah 5')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Now playing Al-Baqarah, ayah 5. Open reader' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
    expect(actions.toggle).toHaveBeenCalledTimes(1);
  });

  it('offers Play while paused', async () => {
    usePlayer.setState({ chapter: 2, verseKey: '2:5', playing: false, ...actions });
    await render(wrap(<NowPlaying reciterId={7} />));
    await fireEvent.press(screen.getByRole('button', { name: 'Play' }));
    expect(actions.toggle).toHaveBeenCalledTimes(1);
  });

  it('stops the player from the stop button', async () => {
    usePlayer.setState({ chapter: 2, verseKey: '2:5', playing: true, ...actions });
    await render(wrap(<NowPlaying reciterId={7} />));
    await fireEvent.press(screen.getByRole('button', { name: 'Stop recitation' }));
    expect(actions.stop).toHaveBeenCalledTimes(1);
  });

  it('opens the reader at the playing ayah', async () => {
    usePlayer.setState({ chapter: 2, verseKey: '2:5', playing: true, ...actions });
    await render(wrap(<NowPlaying reciterId={7} />));
    await fireEvent.press(screen.getByTestId('now-playing-body'));
    expect(router.push).toHaveBeenCalledWith('/reader/2?verse=5');
  });

  it('hides on the reader of the playing surah', async () => {
    (usePathname as jest.Mock).mockReturnValue('/reader/2');
    usePlayer.setState({ chapter: 2, verseKey: '2:5', playing: true, ...actions });
    await render(wrap(<NowPlaying reciterId={7} />));
    expect(screen.queryByTestId('now-playing')).toBeNull();
  });

  it('falls back to “Surah N” without the chapter list', async () => {
    (useChapters as jest.Mock).mockReturnValue({ data: undefined, error: new Error('Offline') });
    usePlayer.setState({ chapter: 2, verseKey: '2:5', playing: true, ...actions });
    await render(wrap(<NowPlaying reciterId={7} />));
    expect(screen.getByText('Surah 2')).toBeTruthy();
  });

  it('sits 8 pt above the tab bar, and above the tucked pill', async () => {
    jest.useFakeTimers();
    try {
      usePlayer.setState({ chapter: 2, verseKey: '2:5', playing: true, ...actions });
      await render(wrap(<NowPlaying reciterId={7} />));
      // Safe area 34 + tab bar float 12 + bar 64 + gap 8.
      expect(bottomOf()).toBe(118);
      await act(async () => useTabBar.setState({ tucked: true }));
      await act(async () => {
        jest.advanceTimersByTime(30);
      });
      // Mid-spring: on its way, not jumped.
      expect(bottomOf()).toBeLessThan(118);
      expect(bottomOf()).toBeGreaterThan(106);
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
      // Tucked pill is 52 tall.
      expect(bottomOf()).toBeCloseTo(106, 0);
    } finally {
      jest.useRealTimers();
    }
  });

  it.each([480, 1194])(
    'never overlaps the tab pill or the search control, open or tucked, with the same gap (%i wide)',
    async (width) => {
      (useA11y as jest.Mock).mockReturnValue({ reduceMotion: true, reduceTransparency: false });
      jest.useFakeTimers();
      try {
        usePlayer.setState({ chapter: 2, verseKey: '2:5', playing: true, ...actions });
        await render(wrap(<NowPlaying reciterId={7} />));
        const gaps: number[] = [];
        for (const tucked of [false, true]) {
          await act(async () => useTabBar.setState({ tucked }));
          await act(async () => {
            jest.advanceTimersByTime(20);
          });
          // Frames measured up from the screen bottom; NowPlaying spans x 12..width-12, so
          // it shares x with both controls and must clear them vertically.
          const npBottom = bottomOf();
          const row = barRow(width, tucked);
          const rowBottom = insets.bottom + BAR_FLOAT;
          for (const el of [row.tabs, row.search]) {
            const top = rowBottom + (row.height - el.h) / 2 + el.h;
            expect(el.x + el.w).toBeGreaterThan(12);
            expect(el.x).toBeLessThan(width - 12);
            expect(npBottom).toBeGreaterThanOrEqual(top);
          }
          gaps.push(npBottom - (rowBottom + row.height));
        }
        expect(gaps[0]).toBe(8);
        expect(gaps[1]).toBe(gaps[0]);
      } finally {
        jest.useRealTimers();
        (useA11y as jest.Mock).mockReturnValue({ reduceMotion: false, reduceTransparency: false });
      }
    },
  );

  it('springs its lift with the tab bar tuck, so it does not jump', async () => {
    usePlayer.setState({ chapter: 2, verseKey: '2:5', playing: true, ...actions });
    await render(wrap(<NowPlaying reciterId={7} />));
    jest.clearAllMocks();
    await act(async () => useTabBar.setState({ tucked: true }));
    expect(withSpring).toHaveBeenCalledWith(1, { mass: 1, stiffness: 520, damping: 38 });
    expect(withTiming).not.toHaveBeenCalled();
  });

  it('snaps its lift under Reduce Motion', async () => {
    (useA11y as jest.Mock).mockReturnValue({ reduceMotion: true, reduceTransparency: false });
    jest.useFakeTimers();
    try {
      usePlayer.setState({ chapter: 2, verseKey: '2:5', playing: true, ...actions });
      await render(wrap(<NowPlaying reciterId={7} />));
      jest.clearAllMocks();
      await act(async () => useTabBar.setState({ tucked: true }));
      expect(withSpring).not.toHaveBeenCalled();
      expect(withTiming).not.toHaveBeenCalled();
      await act(async () => {
        jest.advanceTimersByTime(20);
      });
      expect(bottomOf()).toBe(106);
    } finally {
      jest.useRealTimers();
      (useA11y as jest.Mock).mockReturnValue({ reduceMotion: false, reduceTransparency: false });
    }
  });

  it('keeps targets at least 44 pt and caps text growth for large type', async () => {
    usePlayer.setState({ chapter: 2, verseKey: '2:5', playing: true, ...actions });
    await render(wrap(<NowPlaying reciterId={7} />));
    for (const name of ['Pause', 'Stop recitation']) {
      const s = StyleSheet.flatten(screen.getByRole('button', { name }).props.style);
      expect(s.minWidth).toBeGreaterThanOrEqual(44);
      expect(s.minHeight).toBeGreaterThanOrEqual(44);
    }
    expect(StyleSheet.flatten(screen.getByTestId('now-playing-body').props.style).minHeight).toBeGreaterThanOrEqual(44);
    expect(StyleSheet.flatten(screen.getByTestId('now-playing-glass').props.style).minHeight).toBe(56);
    expect(screen.getByText('Al-Baqarah').props.maxFontSizeMultiplier).toBe(1.3);
    expect(screen.getByText('Ayah 5').props.maxFontSizeMultiplier).toBe(1.3);
  });

  it('slides in with a spring, or fades under Reduce Motion', async () => {
    usePlayer.setState({ chapter: 2, verseKey: '2:5', playing: true, ...actions });
    await render(wrap(<NowPlaying reciterId={7} />));
    expect(withSpring).toHaveBeenCalled();
    expect(withTiming).not.toHaveBeenCalled();
    await screen.unmount();
    jest.clearAllMocks();
    (useA11y as jest.Mock).mockReturnValue({ reduceMotion: true, reduceTransparency: false });
    await render(wrap(<NowPlaying reciterId={7} />));
    expect(withTiming).toHaveBeenCalledWith(1, { duration: 200 });
    expect(withSpring).not.toHaveBeenCalled();
    (useA11y as jest.Mock).mockReturnValue({ reduceMotion: false, reduceTransparency: false });
  });

  it('stays paused on the surah after it finishes, opening the reader at its start', async () => {
    const engine = new FakeEngine();
    setEngine(engine, new FakeEngine());
    await usePlayer.getState().playChapter(2, [
      { verseKey: '2:1', url: 'u1', segments: [] },
      { verseKey: '2:2', url: 'u2', segments: [] },
    ]);
    await render(wrap(<NowPlaying reciterId={7} />));
    await act(async () => {
      engine.emit({ positionMs: 0 });
      engine.emit({ didJustFinish: true });
    });
    expect(await screen.findByText('Ayah 2')).toBeTruthy();
    await act(async () => {
      engine.emit({ positionMs: 0 });
      engine.emit({ didJustFinish: true });
    });
    expect(usePlayer.getState()).toMatchObject({ chapter: 2, playing: false, verseKey: null });
    expect(screen.getByText('Al-Baqarah')).toBeTruthy();
    expect(screen.queryByText(/^Ayah/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Now playing Al-Baqarah. Open reader' })).toBeTruthy();
    await fireEvent.press(screen.getByTestId('now-playing-body'));
    expect(router.push).toHaveBeenCalledWith('/reader/2');
    // Play replays the surah from its first ayah.
    await fireEvent.press(screen.getByRole('button', { name: 'Play' }));
    expect(engine.loads).toEqual(['u1', 'u2', 'u1']);
  });

  it('mini player and pill show a progress line at index/total', async () => {
    const ayahs = Array.from({ length: 10 }, (_, i) => ({ verseKey: `2:${i + 1}`, url: `u${i + 1}`, segments: [] }));
    (useRecitation as jest.Mock).mockReturnValue({ data: ayahs, error: null });
    usePlayer.setState({ chapter: 2, verseKey: '2:5', playing: true, cursor: { index: 4, ayahRep: 1, rangeRep: 1 }, ...actions });
    await render(wrap(<NowPlaying reciterId={7} />));
    expect(useRecitation).toHaveBeenCalledWith(7, 2);
    const bar = screen.getByRole('progressbar');
    expect(bar.props.accessibilityValue).toEqual({ min: 0, max: 100, now: 50 });
    expect(StyleSheet.flatten(bar.props.style).height).toBe(3);
    // Mounting at a value does not animate; a step does, over 250 ms.
    expect(withTiming).not.toHaveBeenCalled();
    await act(async () => usePlayer.setState({ verseKey: '2:6', cursor: { index: 5, ayahRep: 1, rangeRep: 1 } }));
    expect(screen.getByRole('progressbar').props.accessibilityValue).toEqual({ min: 0, max: 100, now: 60 });
    expect(withTiming).toHaveBeenCalledWith(0.6, { duration: 250 });
    // Glass height is unchanged, so the tab screens' inset still fits.
    expect(StyleSheet.flatten(screen.getByTestId('now-playing-glass').props.style).minHeight).toBe(56);
  });

  it('sets the progress line directly under Reduce Motion', async () => {
    (useA11y as jest.Mock).mockReturnValue({ reduceMotion: true, reduceTransparency: false });
    try {
      const ayahs = Array.from({ length: 4 }, (_, i) => ({ verseKey: `2:${i + 1}`, url: `u${i + 1}`, segments: [] }));
      (useRecitation as jest.Mock).mockReturnValue({ data: ayahs, error: null });
      usePlayer.setState({ chapter: 2, verseKey: '2:1', playing: true, cursor: { index: 0, ayahRep: 1, rangeRep: 1 }, ...actions });
      await render(wrap(<NowPlaying reciterId={7} />));
      jest.clearAllMocks();
      await act(async () => usePlayer.setState({ verseKey: '2:2', cursor: { index: 1, ayahRep: 1, rangeRep: 1 } }));
      expect(screen.getByRole('progressbar').props.accessibilityValue).toEqual({ min: 0, max: 100, now: 50 });
      expect(withTiming).not.toHaveBeenCalled();
    } finally {
      (useA11y as jest.Mock).mockReturnValue({ reduceMotion: false, reduceTransparency: false });
    }
  });

  it('never appears for a single word clip', async () => {
    const word = new FakeEngine();
    setEngine(new FakeEngine(), word);
    await render(wrap(<NowPlaying reciterId={7} />));
    await act(async () => {
      await usePlayer.getState().playWord('https://audio/w.mp3');
    });
    expect(screen.queryByTestId('now-playing')).toBeNull();
    await act(async () => word.emit({ didJustFinish: true }));
    expect(usePlayer.getState()).toMatchObject({ chapter: null, playing: false });
    expect(screen.queryByTestId('now-playing')).toBeNull();
  });
});

describe('useNowPlayingInset', () => {
  function Probe() {
    return <Text>{String(useNowPlayingInset())}</Text>;
  }

  it('reserves room for the pill only while it shows', async () => {
    await render(wrap(<Probe />));
    expect(screen.getByText('0')).toBeTruthy();
    await act(async () => usePlayer.setState({ chapter: 2, verseKey: '2:1' }));
    expect(screen.getByText('64')).toBeTruthy();
  });
});
