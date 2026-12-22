import type { ReactElement } from 'react';
import { ActionSheetIOS, Dimensions, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useActiveLearnerId, useChapters, useRecitation, useReciters, useVerses } from '../../../api/queries';
import { useReadingStats } from '../../../api/reading';
import type { AyahAudio, Chapter, Verse } from '../../../api/types';
import { useAudioClock } from '../../../audio/clock';
import type { AudioEngine } from '../../../audio/engine';
import { setEngine, usePlayer } from '../../../audio/player';
import { usePlayRange } from '../../../state/playRange';
import { haptics } from '../../../haptics';
import { useReaderPosition } from '../../../state/readerPosition';
import { AudioPillSwift } from '../swift/AudioPillSwift';
import { ReaderHeaderSwift } from '../swift/ReaderHeaderSwift';
import { ReaderToolbarSwift } from '../swift/ReaderToolbarSwift';
import { useReaderSettings } from '../readerSettings';
import { copy } from '../../../copy';

jest.mock('../../river/useStartPortionHere', () => ({ useStartPortionHere: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), navigate: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn(), warn: jest.fn() } }));
jest.mock('../../../api/queries', () => ({
  useActiveLearnerId: jest.fn(),
  useChapters: jest.fn(),
  useRecitation: jest.fn(),
  useReciters: jest.fn(),
  useVerses: jest.fn(),
}));
jest.mock('../../../api/reading', () => ({ useReadingStats: jest.fn() }));
let mockGlassOn = true;
jest.mock('../../../ui/a11y', () => ({
  useA11y: () => ({ reduceMotion: false, reduceTransparency: false }),
  useGlassOn: () => mockGlassOn,
  useIsActive: () => true,
}));
jest.mock('../../../ui/native/liquidGlass', () => ({ liquidGlassAvailable: () => true, useLiquidGlass: () => true }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const stub = (): AudioEngine => ({
  load: async () => undefined,
  play: () => undefined,
  pause: () => undefined,
  seekTo: async () => undefined,
  setRate: () => undefined,
  onStatus: () => () => undefined,
  release: () => undefined,
  showOnLockScreen: () => undefined,
  hideFromLockScreen: () => undefined,
});
const araf: Chapter = { id: 7, nameSimple: "Al-A'raf", nameArabic: 'الأعراف', translatedName: 'The Heights', versesCount: 6, revelationPlace: 'makkah', firstPage: 151, bismillahPre: true };
const verses = [1, 2, 3].map((n) => ({ verseKey: `7:${n}`, verseNumber: n, pageNumber: 151, words: [], translations: [] }) as unknown as Verse);
const recitation: AyahAudio[] = [1, 2, 3].map((n) => ({ verseKey: `7:${n}`, url: `u${n}`, segments: [] }));

const frame = { x: 0, y: 0, width: 320, height: 640 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const wrap = (el: ReactElement) => <SafeAreaProvider initialMetrics={{ frame, insets }}>{el}</SafeAreaProvider>;
const stats = (points: number | null) => (useReadingStats as jest.Mock).mockReturnValue({ data: { ayatRead: 0, points, seconds: 0, chapters: [] } });

beforeEach(() => {
  setEngine(stub(), stub());
  usePlayer.setState({ chapter: null, verseKey: null, playing: false, loading: false, range: null, cursor: null });
  usePlayRange.getState().reset();
  usePlayRange.getState().enterChapter(7);
  useAudioClock.setState({ positionMs: 0, durationMs: 0 });
  useReaderSettings.setState({ reciterId: 7, reciterKind: 'ayah', translationId: 20, fontScale: 1.3, showTranslation: true });
  [router.push, router.back, router.replace, router.navigate, haptics.tick].forEach((f) => (f as jest.Mock).mockClear());
  (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
  (useChapters as jest.Mock).mockReturnValue({ data: [araf], isLoading: false, error: null, refetch: jest.fn() });
  (useVerses as jest.Mock).mockReturnValue({ data: verses, isLoading: false, error: null, refetch: jest.fn() });
  (useRecitation as jest.Mock).mockReturnValue({ data: recitation, error: null, refetch: jest.fn() });
  (useReciters as jest.Mock).mockReturnValue({ data: [{ id: 7, name: 'Mishari Alafasy', style: null, kind: 'ayah', source: 'qf' }], isLoading: false, error: null, refetch: jest.fn() });
  stats(1234);
});


type Mod = { $type: string; params: unknown[] };
const labels = () => screen.getAllByRole('button').map((b) => b.props.accessibilityLabel);

describe('ReaderHeaderSwift', () => {
  const header = (extra: Partial<React.ComponentProps<typeof ReaderHeaderSwift>> = {}) => (
    <ReaderHeaderSwift chapter={7} meta={araf} onClose={jest.fn()} {...extra} />
  );

  it('has back, the surah chip and more, in a SwiftUI host', async () => {
    await render(wrap(header({ portion: '2/5' })));
    expect(screen.getByTestId('swiftui-host')).toBeTruthy();
    expect(labels()).toEqual(['Back', "Al-A'raf, surah and juz map", 'More']);
    expect(screen.getByText('2/5')).toBeTruthy();
  });

  it('reveals and hides with a native SwiftUI spring, not a React Native animation', async () => {
    const mods = () => (screen.getByTestId('chrome-bar').props.modifiers as Mod[]);
    await render(wrap(header({ revealed: false })));
    expect(mods().some((m) => m.$type === 'opacity' && m.params[0] === 0)).toBe(true);
    expect(mods().some((m) => m.$type === 'offset' && (m.params[0] as { y: number }).y === -24)).toBe(true);
    expect(mods().some((m) => m.$type === 'animation' && (m.params[0] as { kind: string }).kind === 'snappy')).toBe(true);
    await screen.unmount();
    await render(wrap(header({ revealed: true })));
    expect(mods().some((m) => m.$type === 'opacity' && m.params[0] === 1)).toBe(true);
  });

  it('carries the reading mode switch under the bar, and drops it while the chrome is hidden', async () => {
    await render(wrap(header({ revealed: true })));
    expect(screen.getByTestId('reading-mode-switch')).toBeTruthy();
    expect(screen.getAllByRole('radio')).toHaveLength(2);
    await screen.unmount();
    await render(wrap(header({ revealed: false })));
    expect(screen.queryByTestId('reading-mode-switch')).toBeNull();
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
  });

  it('each button does what its React Native twin does', async () => {
    const onClose = jest.fn();
    await render(wrap(header({ onClose })));
    await fireEvent.press(screen.getByRole('button', { name: "Al-A'raf, surah and juz map" }));
    expect(router.push).toHaveBeenLastCalledWith('/reader/map');
    expect(screen.queryByRole('button', { name: 'Surah and juz map' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    const sheet = jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockImplementation(() => undefined);
    await fireEvent.press(screen.getByRole('button', { name: 'More' }));
    expect(sheet.mock.calls[0][0].options).toEqual(['Listen', 'Reader settings', 'About this surah', 'Hide translation', 'Cancel']);
    sheet.mockRestore();
  });

  it('the chip names the open surah even while another surah is playing', async () => {
    (useChapters as jest.Mock).mockReturnValue({ data: [araf, { ...araf, id: 2, nameSimple: 'Al-Baqarah' }], isLoading: false, error: null, refetch: jest.fn() });
    usePlayer.setState({ chapter: 2, verseKey: '2:1', playing: true });
    await render(wrap(header()));
    expect(screen.getByRole('button', { name: `${araf.nameSimple}, surah and juz map` })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Al-Baqarah, surah and juz map' })).toBeNull();
  });

  it('the tafsir button opens the tafsir for the ayah in view', async () => {
    const onTafsir = jest.fn();
    await render(wrap(header({ onTafsir })));
    expect(screen.getByRole('button', { name: 'Tafsir of this ayah' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Tafsir of this ayah' }));
    expect(onTafsir).toHaveBeenCalled();
  });
});

describe('AudioPillSwift', () => {
  afterEach(() => {
    mockGlassOn = true;
  });

  it('shows the ayah clock and the surah progress while this chapter plays', async () => {
    await act(async () => usePlayer.getState().playChapter(7, recitation));
    await act(async () => useAudioClock.setState({ positionMs: 12_000, durationMs: 31_000 }));
    await render(wrap(<AudioPillSwift chapter={7} visibleVerse={() => null} />));
    expect(screen.getByText('0:12 / 0:31')).toBeTruthy();
    const bar = screen.getByRole('progressbar', { name: 'Surah progress' });
    expect(bar.props.accessibilityValue.now).toBeCloseTo(1 / 3);
  });

  it('Play starts the chapter and the same button then reads Pause', async () => {
    await render(wrap(<AudioPillSwift chapter={7} visibleVerse={() => null} />));
    expect(screen.getByRole('progressbar', { name: 'Surah progress' }).props.accessibilityValue.now).toBe(0);
    await fireEvent.press(screen.getByRole('button', { name: 'Play' }));
    expect(usePlayer.getState()).toMatchObject({ chapter: 7, verseKey: '7:1' });
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
  });

  it('never displays gamified points on the SwiftUI audio pill', async () => {
    await render(wrap(<AudioPillSwift chapter={7} visibleVerse={() => null} />));
    expect(screen.queryByText('1.2k')).toBeNull();
  });

  it('collapsed, it is one native play button with no clock or points', async () => {
    await render(wrap(<AudioPillSwift chapter={7} visibleVerse={() => null} collapsed />));
    expect(labels()).toEqual(['Play']);
    expect(screen.queryByText('0:00 / 0:00')).toBeNull();
    expect(screen.queryByText('1.2k')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Play' }));
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
  });

  it('is glass when glass is on and a solid card when it is reduced', async () => {
    const has = (type: string) => (screen.getByTestId('chrome-bar').props.modifiers as Mod[]).some((m) => m.$type === type);
    await render(wrap(<AudioPillSwift chapter={7} visibleVerse={() => null} />));
    expect(has('glassEffect')).toBe(true);
    await screen.unmount();
    mockGlassOn = false;
    await render(wrap(<AudioPillSwift chapter={7} visibleVerse={() => null} />));
    expect(has('glassEffect')).toBe(false);
    expect(has('background')).toBe(true);
  });
});

describe('ReaderToolbarSwift', () => {
  it('has the translation switch, playback, bookmark and settings in that order, and no search', async () => {
    await render(wrap(<ReaderToolbarSwift chapter={7} visibleVerse={() => null} />));
    expect(labels()).toEqual(['Hide translation', copy.listen, 'Bookmark', 'Reader settings']);
  });

  it('each button acts as the React Native toolbar does', async () => {
    useReaderPosition.setState({ lastReaderPath: '/reader/1' });
    await render(wrap(<ReaderToolbarSwift chapter={7} visibleVerse={() => 3} />));
    await fireEvent.press(screen.getByRole('button', { name: 'Hide translation' }));
    expect(useReaderSettings.getState().showTranslation).toBe(false);
    expect(screen.getByRole('button', { name: 'Show translation' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.listen }));
    expect(router.push).toHaveBeenLastCalledWith('/reader/listen');
    await fireEvent.press(screen.getByRole('button', { name: 'Bookmark' }));
    expect(useReaderPosition.getState().lastReaderPath).toBe('/reader/7?verse=3');
    expect(haptics.tick).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Reader settings' }));
    expect(router.push).toHaveBeenLastCalledWith('/reader/settings');
  });

  it('explains a failed recitation fetch and retries it', async () => {
    const refetch = jest.fn();
    (useRecitation as jest.Mock).mockReturnValue({ data: undefined, error: new Error('Audio unavailable'), refetch });
    await render(wrap(<ReaderToolbarSwift chapter={7} visibleVerse={() => null} />));
    expect(screen.getByText(copy.errorAudio)).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    expect(refetch).toHaveBeenCalled();
  });

  it('collapsed, it is one native button that expands it', async () => {
    const onExpand = jest.fn();
    await render(wrap(<ReaderToolbarSwift chapter={7} visibleVerse={() => null} collapsed onExpand={onExpand} />));
    expect(labels()).toEqual(['Show toolbar']);
    await fireEvent.press(screen.getByRole('button', { name: 'Show toolbar' }));
    expect(onExpand).toHaveBeenCalled();
  });
});

describe('native bars have exact sizes (a percentage width left the pill half-width on the device)', () => {
  const W = Dimensions.get('window').width;
  const host = () => screen.getByTestId('swiftui-host');
  const size = () => {
    const s = StyleSheet.flatten(host().props.style);
    return { width: s.width, height: s.height };
  };

  it('the header is the window wide and 44 pt tall', async () => {
    await render(wrap(<ReaderHeaderSwift chapter={7} meta={araf} onClose={jest.fn()} />));
    expect(size()).toEqual({ width: W, height: 44 });
    expect(host().props.matchContents).toBeUndefined();
  });

  it('the pill is the window less its 12 pt margins, 56 pt tall', async () => {
    await render(wrap(<AudioPillSwift chapter={7} visibleVerse={() => null} />));
    expect(size()).toEqual({ width: W - 24, height: 56 });
    expect(host().props.matchContents).toBeUndefined();
  });

  it('the folded pill and the folded toolbar are 52 pt squares', async () => {
    await render(wrap(<AudioPillSwift chapter={7} visibleVerse={() => null} collapsed />));
    expect(size()).toEqual({ width: 52, height: 52 });
    await screen.unmount();
    await render(wrap(<ReaderToolbarSwift chapter={7} visibleVerse={() => null} collapsed onExpand={jest.fn()} />));
    expect(size()).toEqual({ width: 52, height: 52 });
  });

  it('the open toolbar hugs its buttons', async () => {
    await render(wrap(<ReaderToolbarSwift chapter={7} visibleVerse={() => null} />));
    expect(host().props.matchContents).toBe(true);
    expect(size().height).toBe(64);
  });
});
