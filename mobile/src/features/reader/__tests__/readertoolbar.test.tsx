import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useActiveLearnerId, useChapters, useRecitation, useReciters, useVerses } from '../../../api/queries';
import type { AyahAudio } from '../../../api/types';
import type { AudioEngine } from '../../../audio/engine';
import { setEngine, usePlayer } from '../../../audio/player';
import { haptics } from '../../../haptics';
import { useReaderPosition } from '../../../state/readerPosition';
import { ReaderToolbar } from '../ReaderToolbar';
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
const recitation: AyahAudio[] = [1, 2, 3].map((n) => ({ verseKey: `7:${n}`, url: `u${n}`, segments: [] }));
const wrap = (el: ReactElement) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, bottom: 0, left: 0, right: 0 } }}>{el}</SafeAreaProvider>
);

beforeEach(() => {
  setEngine(stub(), stub());
  usePlayer.setState({ chapter: null, verseKey: null, playing: false, loading: false, range: null, cursor: null });
  useReaderSettings.setState({ reciterId: 7, reciterKind: 'ayah', translationId: 20, fontScale: 1, showTranslation: true });
  useReaderPosition.setState({ lastReaderPath: '/reader/1' });
  [router.push, router.navigate, haptics.tick].forEach((f) => (f as jest.Mock).mockClear());
  (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
  (useChapters as jest.Mock).mockReturnValue({ data: [], isLoading: false, error: null, refetch: jest.fn() });
  (useVerses as jest.Mock).mockReturnValue({ data: [], isLoading: false, error: null, refetch: jest.fn() });
  (useReciters as jest.Mock).mockReturnValue({ data: [], isLoading: false, error: null, refetch: jest.fn() });
  (useRecitation as jest.Mock).mockReturnValue({ data: recitation, error: null, refetch: jest.fn() });
});

describe('ReaderToolbar', () => {
  it('has the translation switch, search, playback, bookmark and settings in that order', async () => {
    await render(wrap(<ReaderToolbar chapter={7} visibleVerse={() => null} />));
    expect(screen.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual([
      'Hide translation',
      'Search',
      'Playback options',
      'Bookmark',
      'Reader settings',
    ]);
    for (const b of screen.getAllByRole('button')) {
      const s = StyleSheet.flatten(b.props.style);
      expect(Math.min(s.width ?? 44, s.height ?? 44)).toBeGreaterThanOrEqual(44);
    }
  });

  it('the first button shows and hides the translation', async () => {
    await render(wrap(<ReaderToolbar chapter={7} visibleVerse={() => null} />));
    await fireEvent.press(screen.getByRole('button', { name: 'Hide translation' }));
    expect(useReaderSettings.getState().showTranslation).toBe(false);
    expect(screen.getByRole('button', { name: 'Show translation' })).toBeTruthy();
  });

  it('search opens the search tab, the centre button the playback sheet, settings the settings sheet', async () => {
    await render(wrap(<ReaderToolbar chapter={7} visibleVerse={() => null} />));
    await fireEvent.press(screen.getByRole('button', { name: 'Search' }));
    expect(router.navigate).toHaveBeenCalledWith('/search');
    await fireEvent.press(screen.getByRole('button', { name: 'Playback options' }));
    expect(router.push).toHaveBeenLastCalledWith('/reader/playback');
    await fireEvent.press(screen.getByRole('button', { name: 'Reader settings' }));
    expect(router.push).toHaveBeenLastCalledWith('/reader/settings');
  });

  it('the bookmark saves the playing ayah, else the one on screen', async () => {
    await render(wrap(<ReaderToolbar chapter={7} visibleVerse={() => 3} />));
    await fireEvent.press(screen.getByRole('button', { name: 'Bookmark' }));
    expect(useReaderPosition.getState().lastReaderPath).toBe('/reader/7?verse=3');
    expect(haptics.tick).toHaveBeenCalled();
    usePlayer.setState({ chapter: 7, verseKey: '7:2' });
    await fireEvent.press(screen.getByRole('button', { name: 'Bookmark' }));
    expect(useReaderPosition.getState().lastReaderPath).toBe('/reader/7?verse=2');
  });

  it('explains a failed recitation fetch and retries it', async () => {
    const refetch = jest.fn();
    (useRecitation as jest.Mock).mockReturnValue({ data: undefined, error: new Error('Offline'), refetch });
    await render(wrap(<ReaderToolbar chapter={7} visibleVerse={() => null} />));
    await fireEvent.press(screen.getByRole('button', { name: /try again|retry/i }));
    expect(refetch).toHaveBeenCalled();
  });

  it('collapsed, it is one round button that expands it', async () => {
    const onExpand = jest.fn();
    await render(wrap(<ReaderToolbar chapter={7} visibleVerse={() => null} collapsed onExpand={onExpand} />));
    expect(screen.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual(['Show toolbar']);
    expect(StyleSheet.flatten(screen.getByRole('button').props.style)).toMatchObject({ width: 52, height: 52 });
    await fireEvent.press(screen.getByRole('button', { name: 'Show toolbar' }));
    expect(onExpand).toHaveBeenCalled();
  });
});
