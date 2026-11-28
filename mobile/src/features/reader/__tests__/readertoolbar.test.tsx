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
import { copy } from '../../../copy';
import { ReaderHeader } from '../ReaderHeader';
import { readerMenuItems } from '../readerMenu';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('../../river/useStartPortionHere', () => ({ useStartPortionHere: () => null }));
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
  it('has the translation switch, playback, bookmark and settings in that order, and no search', async () => {
    await render(wrap(<ReaderToolbar chapter={7} visibleVerse={() => null} />));
    expect(screen.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual([
      'Hide translation',
      copy.listen,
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

  it('the centre button opens the playback sheet, settings the settings sheet', async () => {
    await render(wrap(<ReaderToolbar chapter={7} visibleVerse={() => null} />));
    await fireEvent.press(screen.getByRole('button', { name: copy.listen }));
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

describe('translated reader controls', () => {
  it("the toolbar's centre button reads Listen and opens /reader/playback", async () => {
    await render(wrap(<ReaderToolbar chapter={7} visibleVerse={() => null} />));
    expect(screen.getByText(copy.listen)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.listen }));
    expect(router.push).toHaveBeenCalledWith('/reader/playback');
  });

  it('no hard-coded English labels remain in the toolbar', async () => {
    await render(wrap(<ReaderToolbar chapter={7} visibleVerse={() => null} />));
    expect(screen.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual([
      copy.hideTranslation,
      copy.listen,
      copy.readerBookmark,
      copy.readerSettings,
    ]);
    for (const caption of [copy.readerTranslation, copy.listen, copy.bookmarkSave, copy.readerSettingsShort]) {
      expect(screen.getAllByText(caption).length).toBeGreaterThan(0);
    }
    expect(screen.queryByText('English')).toBeNull();
    expect(screen.queryByText('Audio')).toBeNull();
  });
});

describe('Meanings toggle in the header', () => {
  const araf = { id: 7, nameSimple: "Al-A'raf", nameArabic: 'الأعراف', versesCount: 206 } as never;
  const head = (extra = {}) => render(wrap(<ReaderHeader chapter={7} meta={araf} onClose={jest.fn()} {...extra} />));
  beforeEach(() => useReaderSettings.setState({ layout: 'wordByWord', showWordMeanings: true }));
  afterEach(() => jest.restoreAllMocks());

  it('the header has a Meanings toggle whose checked state follows showWordMeanings, in Study only', async () => {
    await head();
    const toggle = screen.getByRole('switch', { name: copy.readerMeanings });
    expect(toggle.props.accessibilityState.checked).toBe(true);
    expect(StyleSheet.flatten(toggle.props.style).minHeight).toBeGreaterThanOrEqual(44);
    await screen.unmount();
    useReaderSettings.setState({ showWordMeanings: false });
    await head();
    expect(screen.getByRole('switch', { name: copy.readerMeanings }).props.accessibilityState.checked).toBe(false);
    await screen.unmount();
    useReaderSettings.setState({ layout: 'mushaf' });
    await head();
    expect(screen.queryByRole('switch', { name: copy.readerMeanings })).toBeNull();
  });

  it('pressing it flips the setting', async () => {
    await head();
    await fireEvent.press(screen.getByRole('switch', { name: copy.readerMeanings }));
    expect(useReaderSettings.getState().showWordMeanings).toBe(false);
  });

  it('at 320 pt the tafsir button stays and Meanings moves into the More menu', async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue({ width: 320, height: 640, scale: 2, fontScale: 1 });
    await head({ onTafsir: jest.fn() });
    expect(screen.queryByRole('switch', { name: copy.readerMeanings })).toBeNull();
    expect(screen.getByRole('button', { name: copy.readerTafsir })).toBeTruthy();
    const set = jest.fn();
    const items = readerMenuItems({ showTranslation: true, setShowTranslation: jest.fn(), push: jest.fn(), meanings: { shown: true, set } });
    const item = items.find((i) => i.title === copy.readerHideMeanings)!;
    item.run();
    expect(set).toHaveBeenCalledWith(false);
    expect(readerMenuItems({ showTranslation: true, setShowTranslation: jest.fn(), push: jest.fn(), meanings: { shown: false, set } }).some((i) => i.title === copy.readerShowMeanings)).toBe(true);
  });

  it("the portion chip's spoken label comes from copy", async () => {
    await head({ portion: '2/5' });
    expect(screen.getByLabelText(copy.readerPortionProgress(2, 5))).toBeTruthy();
  });
});
