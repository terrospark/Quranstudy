import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Platform, StyleSheet, Text } from 'react-native';
import { NativeTabs } from 'expo-router/native-tabs';
import { isLiquidGlassAvailable } from 'expo-glass-effect';
import { withSpring, withTiming } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router, usePathname } from 'expo-router';
import { useChapters, useRecitation } from '../../api/queries';
import type { AudioEngine, EngineStatus } from '../../audio/engine';
import { setEngine, usePlayer } from '../../audio/player';
import { useInterfaceLanguage } from '../../i18n/store';
import { useWelcome } from '../../state/welcome';
import { latinWordsOn } from '../../test-utils/spokenText';
import { useA11y } from '../a11y';
import { NowPlaying, NowPlayingAccessory, nowPlayingVisible, useTabContentInset } from '../NowPlaying';
import { FLOATING_BAR_GAP, FLOATING_BAR_HEIGHT } from '../tabs/tabItems';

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
jest.mock('expo-router/native-tabs', () => ({
  NativeTabs: { BottomAccessory: { usePlacement: jest.fn(() => 'regular') } },
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, usePathname: jest.fn(() => '/today') }));
let mockWidth = 390;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 844, scale: 2, fontScale: 1 }),
}));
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

const placement = NativeTabs.BottomAccessory.usePlacement as jest.Mock;

const actions = { toggle: jest.fn(), stop: jest.fn() };
const real = { toggle: usePlayer.getState().toggle, stop: usePlayer.getState().stop };

beforeEach(() => {
  jest.clearAllMocks();
  mockWidth = 390;
  usePlayer.setState(real);
  setEngine(new FakeEngine(), new FakeEngine());
  placement.mockReturnValue('regular');
  (isLiquidGlassAvailable as jest.Mock).mockReturnValue(false);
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

  it('speaks Arabic, but for the surah’s name', async () => {
    useWelcome.setState({ done: true });
    useInterfaceLanguage.setState({ account: 'ar', byLearner: {} });
    try {
      usePlayer.setState({ chapter: 2, verseKey: '2:5', playing: true, ...actions });
      await render(wrap(<NowPlaying reciterId={7} />));
      expect(screen.getByTestId('now-playing')).toBeTruthy();
      expect(latinWordsOn(screen.toJSON(), ['Al-Baqarah'])).toEqual([]);
    } finally {
      await act(async () => useInterfaceLanguage.setState({ account: null, byLearner: {} }));
    }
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

  it('on a phone the floating pill sits above the floating bar', async () => {
    usePlayer.setState({ chapter: 2, verseKey: '2:5', playing: true, ...actions });
    await render(wrap(<NowPlaying reciterId={7} />));
    expect(StyleSheet.flatten(screen.getByTestId('now-playing').props.style).bottom).toBe(
      insets.bottom + FLOATING_BAR_GAP + FLOATING_BAR_HEIGHT + 8,
    );
  });

  it('on a tablet the floating pill sits above the tablet bar', async () => {
    mockWidth = 1194;
    usePlayer.setState({ chapter: 2, verseKey: '2:5', playing: true, ...actions });
    await render(wrap(<NowPlaying reciterId={7} />));
    expect(StyleSheet.flatten(screen.getByTestId('now-playing').props.style).bottom).toBe(
      insets.bottom + FLOATING_BAR_GAP + FLOATING_BAR_HEIGHT + 8,
    );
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
    expect(screen.getByText('Al-Baqarah').props.maxFontSizeMultiplier).toBe(2);
    expect(screen.getByText('Ayah 5').props.maxFontSizeMultiplier).toBe(2);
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
    expect(useRecitation).toHaveBeenCalledWith(7, 2, 'ayah', 'qf');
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

describe('useTabContentInset', () => {
  function Probe() {
    return <Text>{String(useTabContentInset())}</Text>;
  }

  it('on a tablet clears the bar, and the pill too once a surah is loaded', async () => {
    mockWidth = 1194;
    (isLiquidGlassAvailable as jest.Mock).mockReturnValue(true);
    await render(wrap(<Probe />));
    expect(screen.getByText(String(FLOATING_BAR_HEIGHT + FLOATING_BAR_GAP))).toBeTruthy();
    await act(async () => usePlayer.setState({ chapter: 2, verseKey: '2:1' }));
    expect(screen.getByText(String(FLOATING_BAR_HEIGHT + FLOATING_BAR_GAP + 64))).toBeTruthy();
  });

  it('is 0 when Liquid Glass is available', async () => {
    (isLiquidGlassAvailable as jest.Mock).mockReturnValue(true);
    usePlayer.setState({ chapter: 2, verseKey: '2:1' });
    await render(wrap(<Probe />));
    expect(screen.getByText('0')).toBeTruthy();
  });

  it('on a phone with the floating bar clears the bar, and the pill too once a surah is loaded', async () => {
    await render(wrap(<Probe />));
    expect(screen.getByText(String(FLOATING_BAR_HEIGHT + FLOATING_BAR_GAP))).toBeTruthy();
    await act(async () => usePlayer.setState({ chapter: 2, verseKey: '2:1' }));
    expect(screen.getByText(String(FLOATING_BAR_HEIGHT + FLOATING_BAR_GAP + 64))).toBeTruthy();
  });

  it('on Android also clears the system navigation bar, which the bar floats above', async () => {
    const os = Platform.OS;
    Platform.OS = 'android';
    try {
      await render(wrap(<Probe />));
      // Android draws edge to edge and scroll views do not inset themselves there.
      expect(screen.getByText(String(FLOATING_BAR_HEIGHT + FLOATING_BAR_GAP + insets.bottom))).toBeTruthy();
    } finally {
      Platform.OS = os;
    }
  });
});

describe('NowPlayingAccessory', () => {
  const play = () => usePlayer.setState({ chapter: 2, verseKey: '2:5', playing: true, cursor: { index: 4, ayahRep: 1, rangeRep: 1 }, ...actions });
  beforeEach(() => {
    (useRecitation as jest.Mock).mockReturnValue({
      data: Array.from({ length: 10 }, (_, i) => ({ verseKey: `2:${i + 1}`, url: `u${i + 1}`, segments: [] })),
      error: null,
    });
  });

  it('the accessory at regular placement shows surah, ayah, play/pause and stop', async () => {
    play();
    await render(wrap(<NowPlayingAccessory reciterId={7} />));
    expect(screen.getByText('Al-Baqarah')).toBeTruthy();
    expect(screen.getByText('Ayah 5')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Stop recitation' })).toBeTruthy();
    expect(screen.getByRole('progressbar')).toBeTruthy();
    expect(screen.queryByTestId('now-playing-glass')).toBeNull();
  });

  it('the accessory at inline placement shows the surah and play/pause only', async () => {
    placement.mockReturnValue('inline');
    play();
    await render(wrap(<NowPlayingAccessory reciterId={7} />));
    expect(screen.getByText('Al-Baqarah')).toBeTruthy();
    expect(screen.queryByText('Ayah 5')).toBeNull();
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Stop recitation' })).toBeNull();
    expect(screen.getByRole('progressbar')).toBeTruthy();
  });

  it('tapping the accessory opens the reader at the playing ayah', async () => {
    play();
    await render(wrap(<NowPlayingAccessory reciterId={7} />));
    await fireEvent.press(screen.getByTestId('now-playing-body'));
    expect(router.push).toHaveBeenCalledWith('/reader/2?verse=5');
  });

  it('the accessory renders nothing on the reader of the playing surah', async () => {
    (usePathname as jest.Mock).mockReturnValue('/reader/2');
    play();
    await render(wrap(<NowPlayingAccessory reciterId={7} />));
    expect(screen.queryByTestId('now-playing-accessory')).toBeNull();
  });

  it('the accessory renders nothing when nothing is loaded', async () => {
    await render(wrap(<NowPlayingAccessory reciterId={7} />));
    expect(screen.queryByTestId('now-playing-accessory')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
