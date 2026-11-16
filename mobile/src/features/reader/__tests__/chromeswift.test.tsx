import type { ReactElement } from 'react';
import { Dimensions, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useActiveLearnerId, useChapters, useRecitation, useReciters, useVerses } from '../../../api/queries';
import type { AyahAudio, Chapter, Verse } from '../../../api/types';
import type { AudioEngine } from '../../../audio/engine';
import { setEngine, usePlayer } from '../../../audio/player';
import { usePlayRange } from '../../../state/playRange';
import { ReaderHeaderSwift } from '../swift/ReaderHeaderSwift';
import { ReaderPlaybackBarSwift } from '../swift/ReaderPlaybackBarSwift';
import { useReaderSettings } from '../readerSettings';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), navigate: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn(), warn: jest.fn() } }));
jest.mock('../../../api/queries', () => ({
  useActiveLearnerId: jest.fn(),
  useChapters: jest.fn(),
  useRecitation: jest.fn(),
  useReciters: jest.fn(),
  useVerses: jest.fn(),
}));
jest.mock('../../../ui/a11y', () => ({
  useA11y: () => ({ reduceMotion: false, reduceTransparency: false }),
  useGlassOn: () => true,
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

beforeEach(() => {
  setEngine(stub(), stub());
  usePlayer.setState({ chapter: null, verseKey: null, playing: false, loading: false, range: null, cursor: null });
  usePlayRange.getState().reset();
  usePlayRange.getState().enterChapter(7);
  useReaderSettings.setState({ reciterId: 7, translationId: 20, fontScale: 1.3, showTranslation: true });
  [router.push, router.back, router.replace, router.navigate].forEach((f) => (f as jest.Mock).mockClear());
  (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
  (useChapters as jest.Mock).mockReturnValue({ data: [araf], isLoading: false, error: null, refetch: jest.fn() });
  (useVerses as jest.Mock).mockReturnValue({ data: verses, isLoading: false, error: null, refetch: jest.fn() });
  (useRecitation as jest.Mock).mockReturnValue({ data: recitation, error: null, refetch: jest.fn() });
  (useReciters as jest.Mock).mockReturnValue({ data: [{ id: 7, name: 'Mishari Alafasy', style: null }], isLoading: false, error: null, refetch: jest.fn() });
});

describe('ReaderHeaderSwift', () => {
  it('has a plain Back, centered surah, Aa and More in one SwiftUI header', async () => {
    await render(wrap(<ReaderHeaderSwift chapter={7} meta={araf} onClose={jest.fn()} />));
    expect(screen.getByTestId('swiftui-reader-header')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
    expect(screen.getByText("Al-A'raf")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reader settings' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'More' })).toBeTruthy();
  });

  it('settings and back keep their actions', async () => {
    const onClose = jest.fn();
    await render(wrap(<ReaderHeaderSwift chapter={7} meta={araf} onClose={onClose} />));
    await fireEvent.press(screen.getByRole('button', { name: 'Reader settings' }));
    expect(router.push).toHaveBeenLastCalledWith('/reader/settings');
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('ReaderPlaybackBarSwift', () => {
  it('shows the verse and progress and routes to reciter and playback sheets', async () => {
    await render(wrap(<ReaderPlaybackBarSwift chapter={7} visibleVerse={() => 3} />));
    expect(screen.getByTestId('swiftui-playback-bar')).toBeTruthy();
    expect(screen.getByText('7:3')).toBeTruthy();
    expect(screen.getByLabelText('Playback progress')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Reciter: Mishari Alafasy' }));
    expect(router.push).toHaveBeenLastCalledWith('/reader/reciter');
    await fireEvent.press(screen.getByRole('button', { name: 'Playback options' }));
    expect(router.push).toHaveBeenLastCalledWith('/reader/playback');
  });

  it('Play starts the chapter and retains a 44 pt button when compact', async () => {
    const onExpand = jest.fn();
    await render(wrap(<ReaderPlaybackBarSwift chapter={7} visibleVerse={() => null} collapsed onExpand={onExpand} />));
    expect(screen.getByTestId('swiftui-playback-bar')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Play' }));
    expect(usePlayer.getState()).toMatchObject({ chapter: 7, verseKey: '7:1' });
    await fireEvent.press(screen.getByRole('button', { name: 'Show playback controls' }));
    expect(onExpand).toHaveBeenCalled();
  });
});

describe('SwiftUI chrome sizes', () => {
  const width = Dimensions.get('window').width;
  const size = (id: string) => {
    const style = StyleSheet.flatten(screen.getByTestId(id).props.style);
    return { width: style.width, height: style.height };
  };

  it('header includes safe area plus the 44 pt control row', async () => {
    await render(wrap(<ReaderHeaderSwift chapter={7} meta={araf} onClose={jest.fn()} />));
    expect(size('swiftui-reader-header')).toEqual({ width, height: 44 });
  });

  it('playback bar is full width, and the collapsed bar remains 236×52', async () => {
    await render(wrap(<ReaderPlaybackBarSwift chapter={7} visibleVerse={() => null} />));
    expect(size('swiftui-playback-bar')).toEqual({ width, height: 68 });
    await screen.unmount();
    await render(wrap(<ReaderPlaybackBarSwift chapter={7} visibleVerse={() => null} collapsed onExpand={jest.fn()} />));
    expect(size('swiftui-playback-bar')).toEqual({ width: 236, height: 52 });
  });
});
