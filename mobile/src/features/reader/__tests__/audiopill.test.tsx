import type { ReactElement } from 'react';
import { ActionSheetIOS, Alert, Platform, StyleSheet } from 'react-native';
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
import { AudioPill } from '../AudioPill';
import { ReaderHeader } from '../ReaderHeader';
import { readerMenuItems, showReaderMenu } from '../readerMenu';
import { useReaderSettings } from '../readerSettings';
import { ActionMenuHost } from '../../../ui/ActionMenu';

jest.mock('../../river/useStartPortionHere', () => ({ useStartPortionHere: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn(), warn: jest.fn() } }));
jest.mock('../../../api/queries', () => ({
  useActiveLearnerId: jest.fn(),
  useChapters: jest.fn(),
  useRecitation: jest.fn(),
  useReciters: jest.fn(),
  useVerses: jest.fn(),
}));
jest.mock('../../../api/reading', () => ({ useReadingStats: jest.fn() }));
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
const stats = (points: number | null) => (useReadingStats as jest.Mock).mockReturnValue({ data: { ayatRead: 0, points, seconds: 0, chapters: [] } });

beforeEach(() => {
  setEngine(stub(), stub());
  usePlayer.setState({ chapter: null, verseKey: null, playing: false, loading: false, range: null, cursor: null });
  usePlayRange.getState().reset();
  usePlayRange.getState().enterChapter(7);
  useAudioClock.setState({ positionMs: 0, durationMs: 0 });
  useReaderSettings.setState({ reciterId: 7, reciterKind: 'ayah', translationId: 20, fontScale: 1.3, showTranslation: true });
  [router.push, router.back, router.replace].forEach((f) => (f as jest.Mock).mockClear());
  (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
  (useChapters as jest.Mock).mockReturnValue({ data: [araf], isLoading: false, error: null, refetch: jest.fn() });
  (useVerses as jest.Mock).mockReturnValue({ data: verses, isLoading: false, error: null, refetch: jest.fn() });
  (useRecitation as jest.Mock).mockReturnValue({ data: recitation, error: null, refetch: jest.fn() });
  (useReciters as jest.Mock).mockReturnValue({ data: [{ id: 7, name: 'Mishari Alafasy', style: null, kind: 'ayah', source: 'qf' }], isLoading: false, error: null, refetch: jest.fn() });
  stats(1234);
});

describe('AudioPill', () => {
  it('shows the ayah clock while this chapter plays', async () => {
    await act(async () => usePlayer.getState().playChapter(7, recitation));
    await act(async () => useAudioClock.setState({ positionMs: 12_000, durationMs: 31_000 }));
    await render(wrap(<AudioPill chapter={7} visibleVerse={() => null} />));
    expect(screen.getByText('0:12 / 0:31')).toBeTruthy();
  });

  it('shows 0:00 before anything plays, with Play disabled only without audio', async () => {
    await render(wrap(<AudioPill chapter={7} visibleVerse={() => null} />));
    expect(screen.getByText('0:00 / 0:00')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Play' }).props.accessibilityState).toMatchObject({ disabled: false });
  });

  it('Play starts the chapter and the same button then reads Pause', async () => {
    await render(wrap(<AudioPill chapter={7} visibleVerse={() => null} />));
    await fireEvent.press(screen.getByRole('button', { name: 'Play' }));
    expect(usePlayer.getState()).toMatchObject({ chapter: 7, verseKey: '7:1' });
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
  });

  it('never displays gamified points on the audio pill', async () => {
    await render(wrap(<AudioPill chapter={7} visibleVerse={() => null} />));
    expect(screen.queryByText('1.2k')).toBeNull();
    expect(screen.queryByLabelText(/points/i)).toBeNull();
  });

  it('every control keeps a 44 pt hit area on a 320 pt phone at 130% text', async () => {
    await render(wrap(<AudioPill chapter={7} visibleVerse={() => null} />));
    const play = StyleSheet.flatten(screen.getByRole('button', { name: 'Play' }).props.style);
    expect(play.width).toBeGreaterThanOrEqual(44);
    expect(play.height).toBeGreaterThanOrEqual(44);
  });
});

describe('AudioPill collapsed', () => {
  it('is one round play button that still plays, with no clock or points', async () => {
    await render(wrap(<AudioPill chapter={7} visibleVerse={() => null} collapsed />));
    expect(screen.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual(['Play']);
    expect(StyleSheet.flatten(screen.getByRole('button').props.style)).toMatchObject({ width: 52, height: 52 });
    expect(screen.queryByText('0:00 / 0:00')).toBeNull();
    expect(screen.queryByText('1.2k')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Play' }));
    expect(usePlayer.getState()).toMatchObject({ chapter: 7, verseKey: '7:1' });
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
  });
});

describe('ReaderHeader', () => {
  const header = (extra: Partial<React.ComponentProps<typeof ReaderHeader>> = {}) => (
    <ReaderHeader chapter={7} meta={araf} onClose={jest.fn()} {...extra} />
  );

  it('has exactly back, the surah chip and more: one way to the map, one way out', async () => {
    await render(wrap(header()));
    expect(screen.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual([
      'Back',
      "Al-A'raf, surah and juz map",
      'More',
    ]);
  });

  it('shows the tafsir button only when it can open, and opens it', async () => {
    const onTafsir = jest.fn();
    await render(wrap(header({ onTafsir })));
    await fireEvent.press(screen.getByRole('button', { name: 'Tafsir of this ayah' }));
    expect(onTafsir).toHaveBeenCalledTimes(1);
  });

  it('keeps a 44 pt hit area on every button at 320 pt', async () => {
    await render(wrap(header({ portion: '2/5' })));
    for (const b of screen.getAllByRole('button')) {
      const s = StyleSheet.flatten(b.props.style);
      if (s.minHeight !== undefined || s.height !== undefined) expect(Math.max(s.minHeight ?? 0, s.height ?? 0)).toBeGreaterThanOrEqual(44);
    }
    expect(screen.getByText('2/5')).toBeTruthy();
  });

  it('the chip opens the map, back leaves', async () => {
    const onClose = jest.fn();
    await render(wrap(header({ onClose })));
    await fireEvent.press(screen.getByRole('button', { name: "Al-A'raf, surah and juz map" }));
    expect(router.push).toHaveBeenLastCalledWith('/reader/map');
    expect(screen.queryByRole('button', { name: 'Surah and juz map' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('the chip names the open surah even while another surah is playing', async () => {
    (useChapters as jest.Mock).mockReturnValue({ data: [araf, { ...araf, id: 2, nameSimple: 'Al-Baqarah' }], isLoading: false, error: null, refetch: jest.fn() });
    usePlayer.setState({ chapter: 2, verseKey: '2:1', playing: true });
    await render(wrap(header()));
    expect(screen.getByRole('button', { name: `${araf.nameSimple}, surah and juz map` })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Al-Baqarah, surah and juz map' })).toBeNull();
  });

  it('falls back to "Surah 7" without chapter data', async () => {
    await render(wrap(header({ meta: undefined })));
    expect(screen.getByRole('button', { name: 'Surah 7, surah and juz map' })).toBeTruthy();
  });

  it('More opens the action sheet with playback, settings and the translation switch', async () => {
    const original = Platform.OS;
    Object.defineProperty(Platform, 'OS', { configurable: true, get: () => 'ios' });
    const sheet = jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockImplementation(() => undefined);
    await render(wrap(header()));
    await fireEvent.press(screen.getByRole('button', { name: 'More' }));
    expect(sheet.mock.calls[0][0].options).toEqual(['Listen', 'Reader settings', 'About this surah', 'Hide translation', 'Cancel']);
    expect(sheet.mock.calls[0][0].cancelButtonIndex).toBe(4);
    sheet.mockRestore();
    Object.defineProperty(Platform, 'OS', { configurable: true, value: original, writable: true });
  });
});

describe('the reader menu', () => {
  it('lists playback, settings and the translation switch, and each one acts', () => {
    const setShow = jest.fn();
    const items = readerMenuItems({ translation: { shown: false, set: setShow }, push: router.push as (p: string) => void });
    expect(items.map((i) => i.title)).toEqual(['Listen', 'Reader settings', 'Show translation']);
    items[0].run();
    expect(router.push).toHaveBeenLastCalledWith('/reader/playback');
    items[1].run();
    expect(router.push).toHaveBeenLastCalledWith('/reader/settings');
    items[2].run();
    expect(setShow).toHaveBeenCalledWith(true);
  });

  it('opens the app\'s own menu off iOS (browser, Android), with a Cancel item', async () => {
    const original = Platform.OS;
    Object.defineProperty(Platform, 'OS', { configurable: true, get: () => 'web' });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const run = jest.fn();
    await render(wrap(<ActionMenuHost />));
    await act(async () => showReaderMenu([{ title: 'Playback', run }, { title: 'Settings', run: jest.fn() }]));
    expect(alert).not.toHaveBeenCalled();
    expect(screen.getByText('Settings')).toBeTruthy();
    expect(screen.getByText('Cancel')).toBeTruthy();
    await fireEvent.press(screen.getByText('Playback'));
    expect(run).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Settings')).toBeNull();
    alert.mockRestore();
    Object.defineProperty(Platform, 'OS', { configurable: true, value: original, writable: true });
  });
});
