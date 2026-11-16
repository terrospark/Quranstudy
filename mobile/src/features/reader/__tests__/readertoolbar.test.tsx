import type { ReactElement } from 'react';
import { ActionSheetIOS, StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useActiveLearnerId, useChapters, useRecitation, useReciters, useVerses } from '../../../api/queries';
import type { AyahAudio, Chapter } from '../../../api/types';
import type { AudioEngine } from '../../../audio/engine';
import { setEngine, usePlayer } from '../../../audio/player';
import { haptics } from '../../../haptics';
import { useReaderPosition } from '../../../state/readerPosition';
import { ReaderHeader } from '../ReaderHeader';
import { ReaderPlaybackBar } from '../ReaderPlaybackBar';
import { useReaderSettings } from '../readerSettings';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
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
const meta: Chapter = { id: 7, nameSimple: "Al-A'raf", nameArabic: 'الأعراف', translatedName: 'The Heights', versesCount: 6, revelationPlace: 'makkah', firstPage: 151, bismillahPre: true };
const recitation: AyahAudio[] = [1, 2, 3].map((n) => ({ verseKey: `7:${n}`, url: `u${n}`, segments: [] }));
const wrap = (el: ReactElement) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, bottom: 0, left: 0, right: 0 } }}>{el}</SafeAreaProvider>
);

beforeEach(() => {
  setEngine(stub(), stub());
  usePlayer.setState({ chapter: null, verseKey: null, playing: false, loading: false, range: null, cursor: null });
  useReaderSettings.setState({ reciterId: 7, translationId: 20, fontScale: 1, showTranslation: true });
  useReaderPosition.setState({ lastReaderPath: '/reader/1' });
  [router.push, router.navigate, haptics.tick, ActionSheetIOS.showActionSheetWithOptions].forEach((fn) => {
    if (typeof fn === 'function' && 'mockClear' in fn) (fn as jest.Mock).mockClear();
  });
  (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
  (useChapters as jest.Mock).mockReturnValue({ data: [meta], isLoading: false, error: null, refetch: jest.fn() });
  (useVerses as jest.Mock).mockReturnValue({ data: [], isLoading: false, error: null, refetch: jest.fn() });
  (useReciters as jest.Mock).mockReturnValue({ data: [{ id: 7, name: 'Mishari Alafasy', style: null }], isLoading: false, error: null, refetch: jest.fn() });
  (useRecitation as jest.Mock).mockReturnValue({ data: recitation, error: null, refetch: jest.fn() });
});

describe('ReaderHeader', () => {
  it('has plain Back, centered surah, Aa and More controls with 44 pt targets', async () => {
    await render(wrap(<ReaderHeader chapter={7} meta={meta} onClose={jest.fn()} />));
    expect(screen.getByText("Al-A'raf")).toBeTruthy();
    expect(screen.getAllByRole('button').map((button) => button.props.accessibilityLabel)).toEqual([
      'Back',
      'Reader settings',
      'More',
    ]);
    for (const button of screen.getAllByRole('button')) {
      const style = StyleSheet.flatten(button.props.style);
      expect(style.width).toBeGreaterThanOrEqual(44);
      expect(style.height).toBeGreaterThanOrEqual(44);
    }
  });

  it('opens settings and provides search, bookmark and translation through More', async () => {
    await render(wrap(<ReaderHeader chapter={7} meta={meta} onClose={jest.fn()} visibleVerse={() => 3} onTafsir={jest.fn()} />));
    await fireEvent.press(screen.getByRole('button', { name: 'Reader settings' }));
    expect(router.push).toHaveBeenCalledWith('/reader/settings');

    const showMenu = jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockImplementation((_options, callback) => callback(4));
    await fireEvent.press(screen.getByRole('button', { name: 'More' }));
    expect(useReaderPosition.getState().lastReaderPath).toBe('/reader/7?verse=3');
    expect(showMenu).toHaveBeenCalledWith(
      expect.objectContaining({ options: expect.arrayContaining(['Search', 'Bookmark', 'Hide translation']) }),
      expect.any(Function),
    );
    showMenu.mockRestore();
  });
});

describe('ReaderPlaybackBar', () => {
  it('keeps play, reciter and playback options in one paper bar', async () => {
    await render(wrap(<ReaderPlaybackBar chapter={7} visibleVerse={() => 2} />));
    expect(screen.getByText('7:2')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Playback progress' })).toBeTruthy();
    expect(screen.getAllByRole('button').map((button) => button.props.accessibilityLabel)).toEqual([
      'Play',
      'Reciter: Mishari Alafasy',
      'Playback options',
    ]);
    for (const button of screen.getAllByRole('button')) {
      const style = StyleSheet.flatten(button.props.style);
      expect(Math.min(style.width ?? 44, style.height ?? 44)).toBeGreaterThanOrEqual(44);
    }
  });

  it('opens the reciter and playback sheets', async () => {
    await render(wrap(<ReaderPlaybackBar chapter={7} visibleVerse={() => null} />));
    await fireEvent.press(screen.getByRole('button', { name: 'Reciter: Mishari Alafasy' }));
    expect(router.push).toHaveBeenLastCalledWith('/reader/reciter');
    await fireEvent.press(screen.getByRole('button', { name: 'Playback options' }));
    expect(router.push).toHaveBeenLastCalledWith('/reader/playback');
  });

  it('has one compact play-and-expand form', async () => {
    const onExpand = jest.fn();
    await render(wrap(<ReaderPlaybackBar chapter={7} visibleVerse={() => null} collapsed onExpand={onExpand} />));
    expect(screen.getAllByRole('button').map((button) => button.props.accessibilityLabel)).toEqual(['Play', 'Show playback controls']);
    await fireEvent.press(screen.getByRole('button', { name: 'Show playback controls' }));
    expect(onExpand).toHaveBeenCalled();
  });
});
