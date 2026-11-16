import type { ReactElement } from 'react';
import { ActionSheetIOS, Alert, Platform, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useActiveLearnerId, useChapters, useRecitation, useReciters, useVerses } from '../../../api/queries';
import type { AyahAudio, Chapter, Verse } from '../../../api/types';
import type { AudioEngine } from '../../../audio/engine';
import { setEngine, usePlayer } from '../../../audio/player';
import { usePlayRange } from '../../../state/playRange';
import { ReaderHeader } from '../ReaderHeader';
import { ReaderPlaybackBar } from '../ReaderPlaybackBar';
import { readerMenuItems, showReaderMenu } from '../readerMenu';
import { useReaderSettings } from '../readerSettings';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() } }));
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
  [router.push, router.back, router.replace].forEach((f) => (f as jest.Mock).mockClear());
  (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
  (useChapters as jest.Mock).mockReturnValue({ data: [araf], isLoading: false, error: null, refetch: jest.fn() });
  (useVerses as jest.Mock).mockReturnValue({ data: verses, isLoading: false, error: null, refetch: jest.fn() });
  (useRecitation as jest.Mock).mockReturnValue({ data: recitation, error: null, refetch: jest.fn() });
  (useReciters as jest.Mock).mockReturnValue({ data: [{ id: 7, name: 'Mishari Alafasy', style: null }], isLoading: false, error: null, refetch: jest.fn() });
});

describe('ReaderPlaybackBar', () => {
  it('shows the current ayah and an accessible thin progress line', async () => {
    await act(async () => usePlayer.getState().playChapter(7, recitation));
    await render(wrap(<ReaderPlaybackBar chapter={7} visibleVerse={() => 2} />));
    expect(screen.getByText('7:1')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Playback progress' })).toBeTruthy();
  });

  it('Play starts the chapter and the same button then reads Pause', async () => {
    await render(wrap(<ReaderPlaybackBar chapter={7} visibleVerse={() => 2} />));
    await fireEvent.press(screen.getByRole('button', { name: 'Play' }));
    expect(usePlayer.getState()).toMatchObject({ chapter: 7, verseKey: '7:1' });
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
  });

  it('opens the reciter and playback sheets from their labeled controls', async () => {
    await render(wrap(<ReaderPlaybackBar chapter={7} visibleVerse={() => 2} />));
    await fireEvent.press(screen.getByRole('button', { name: 'Reciter: Mishari Alafasy' }));
    expect(router.push).toHaveBeenLastCalledWith('/reader/reciter');
    await fireEvent.press(screen.getByRole('button', { name: 'Playback options' }));
    expect(router.push).toHaveBeenLastCalledWith('/reader/playback');
  });

  it('keeps every control at least 44 pt and lets the compact bar expand', async () => {
    const onExpand = jest.fn();
    await render(wrap(<ReaderPlaybackBar chapter={7} visibleVerse={() => 2} collapsed onExpand={onExpand} />));
    const buttons = screen.getAllByRole('button');
    expect(buttons.map((b) => b.props.accessibilityLabel)).toEqual(['Play', 'Show playback controls']);
    for (const b of buttons) {
      const size = StyleSheet.flatten(b.props.style);
      expect(size.width).toBeGreaterThanOrEqual(44);
      expect(size.height).toBeGreaterThanOrEqual(44);
    }
    await fireEvent.press(screen.getByRole('button', { name: 'Show playback controls' }));
    expect(onExpand).toHaveBeenCalledTimes(1);
  });
});

describe('ReaderHeader', () => {
  const header = (extra: Partial<React.ComponentProps<typeof ReaderHeader>> = {}) => (
    <ReaderHeader chapter={7} meta={araf} onClose={jest.fn()} {...extra} />
  );

  it('has a plain Back, surah name, Aa settings and More header', async () => {
    await render(wrap(header()));
    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
    expect(screen.getByText("Al-A'raf")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reader settings' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'More' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /playback/i })).toBeNull();
  });

  it('opens More actions for Tafsir, bookmark, search and translation', async () => {
    const original = Platform.OS;
    Object.defineProperty(Platform, 'OS', { configurable: true, get: () => 'ios' });
    const sheet = jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockImplementation(() => undefined);
    const onTafsir = jest.fn();
    await render(wrap(header({ onTafsir, visibleVerse: () => 3 })));
    await fireEvent.press(screen.getByRole('button', { name: 'More' }));
    const options = sheet.mock.calls[0][0].options;
    expect(options).toEqual(expect.arrayContaining(['Surah information', 'Surah and juz map', 'Search', 'Bookmark', 'Hide translation']));
    expect(options.at(-1)).toBe('Cancel');
    sheet.mockRestore();
    Object.defineProperty(Platform, 'OS', { configurable: true, value: original, writable: true });
  });

  it('keeps the header controls at least 44 pt', async () => {
    await render(wrap(header()));
    for (const b of screen.getAllByRole('button')) {
      const size = StyleSheet.flatten(b.props.style);
      expect(Math.max(size.minHeight ?? 0, size.height ?? 0)).toBeGreaterThanOrEqual(44);
    }
  });
});

describe('the reader menu', () => {
  it('lists info, map, search and the translation switch and runs selected actions', () => {
    const setShow = jest.fn();
    const push = router.push as (p: string) => void;
    const items = readerMenuItems({ showTranslation: false, setShowTranslation: setShow, push, infoPath: '/reader/info?chapter=7' });
    expect(items.map((i) => i.title)).toEqual(['Surah information', 'Surah and juz map', 'Search', 'Show translation']);
    items[0].run();
    expect(router.push).toHaveBeenLastCalledWith('/reader/info?chapter=7');
    items[2].run();
    expect(router.push).toHaveBeenLastCalledWith('/search');
    items[3].run();
    expect(setShow).toHaveBeenCalledWith(true);
  });

  it('uses an alert off iOS, with a Cancel item', () => {
    const original = Platform.OS;
    Object.defineProperty(Platform, 'OS', { configurable: true, get: () => 'android' });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const run = jest.fn();
    showReaderMenu([{ title: 'Search', run }]);
    const buttons = alert.mock.calls[0][2]!;
    expect(buttons.map((b) => b.text)).toEqual(['Search', 'Cancel']);
    buttons[0].onPress?.();
    expect(run).toHaveBeenCalled();
    alert.mockRestore();
    Object.defineProperty(Platform, 'OS', { configurable: true, value: original, writable: true });
  });
});
