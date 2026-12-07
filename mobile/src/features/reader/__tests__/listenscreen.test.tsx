import type { ReactElement } from 'react';
import { FlatList, I18nManager, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useActiveLearnerId, useChapters, useRecitation, useReciters, useVerses } from '../../../api/queries';
import type { AyahAudio, Chapter, Verse } from '../../../api/types';
import type { AudioEngine } from '../../../audio/engine';
import { setEngine, usePlayer } from '../../../audio/player';
import { usePlayback } from '../../../state/playback';
import { usePlayRange } from '../../../state/playRange';
import { ListenScreen } from '../ListenScreen';
import { copy } from '../../../copy';
import { useReaderSettings } from '../readerSettings';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn(), warn: jest.fn() } }));
jest.mock('../../../api/queries', () => ({
  useActiveLearnerId: jest.fn(),
  useChapters: jest.fn(),
  useRecitation: jest.fn(),
  useReciters: jest.fn(),
  useVerses: jest.fn(),
}));
jest.mock('../../../ui/a11y', () => ({
  ...jest.requireActual('../../../ui/a11y'),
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

const chapter: Chapter = {
  id: 7,
  nameSimple: "Al-A'raf",
  nameArabic: 'الأعراف',
  translatedName: 'The Heights',
  versesCount: 6,
  revelationPlace: 'makkah',
  firstPage: 151,
  bismillahPre: true,
};
const pages = [151, 151, 152, 152, 152, 153];
const verses = pages.map((pageNumber, i) => ({ verseKey: `7:${i + 1}`, verseNumber: i + 1, pageNumber, textUthmani: `ayah ${i + 1}`, words: [{ position: 1, charType: 'word', textUthmani: `w${i + 1}`, location: `7:${i + 1}:1` }], translations: [{ text: `meaning ${i + 1}` }] }) as unknown as Verse);
const recitation: AyahAudio[] = pages.map((_, i) => ({ verseKey: `7:${i + 1}`, url: `u${i + 1}`, segments: [] }));
const reciters = [
  { id: 7, name: 'Mishari Alafasy', style: null, kind: 'ayah' as const, source: 'qf' as const },
  { id: 2, name: 'AbdulBaset AbdulSamad', style: 'Murattal', kind: 'ayah' as const, source: 'qf' as const },
  { id: 160, name: 'Bandar Baleela', style: 'Murattal', kind: 'chapter' as const, source: 'qf' as const },
  { id: 159, name: 'Maher al-Muaiqly', style: 'Murattal', kind: 'chapter' as const, source: 'qf' as const },
  { id: 168, name: 'Muhammad Siddiq al-Minshawi(with kids)', style: 'Kids repeat', kind: 'chapter' as const, source: 'qf' as const },
  { id: 173, name: 'Mishari Rashid al-`Afasy Streaming', style: 'Murattal', kind: 'chapter' as const, source: 'qf' as const },
  { id: 'ar.abdullahbasfar', name: 'Abdullah Basfar', style: null, kind: 'ayah' as const, source: 'alquranCloud' as const },
  { id: 5, name: 'Ahmad Al-Ajmy', style: 'Murattal', kind: 'chapter' as const, source: 'mp3quran' as const },
];

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const wrap = (el: ReactElement) => <SafeAreaProvider initialMetrics={{ frame, insets }}>{el}</SafeAreaProvider>;

beforeEach(() => {
  setEngine(stub(), stub());
  usePlayer.setState({ chapter: null, verseKey: null, playing: false, loading: false, range: null, cursor: null, canSetRate: true });
  usePlayRange.getState().reset();
  usePlayRange.getState().enterChapter(7);
  usePlayback.setState({ prefs: {} });
  useReaderSettings.setState({
    layout: 'mushaf',
    reciterId: 7,
    reciterKind: 'ayah',
    reciterSource: 'qf',
    translationId: 20,
    fontScale: 1,
    showTranslation: true,
  });
  (router.push as jest.Mock).mockClear();
  (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
  (useChapters as jest.Mock).mockReturnValue({ data: [chapter], isLoading: false, error: null, refetch: jest.fn() });
  (useVerses as jest.Mock).mockReturnValue({ data: verses, isLoading: false, error: null, refetch: jest.fn() });
  (useRecitation as jest.Mock).mockReturnValue({ data: recitation, error: null, refetch: jest.fn() });
  (useReciters as jest.Mock).mockReturnValue({ data: reciters, isLoading: false, error: null, refetch: jest.fn() });
});

describe('Listen screen', () => {
  it('shows the surah, the ayah in view with its meaning, and a bead for each ayah', async () => {
    await render(wrap(<ListenScreen />));
    expect(screen.getByText("Al-A'raf")).toBeTruthy();
    expect(screen.getByText('w1')).toBeTruthy();
    expect(screen.getByText('meaning 1')).toBeTruthy();
    for (let n = 1; n <= 6; n++) expect(screen.getByTestId(`listen-bead-${n}`)).toBeTruthy();
    expect(screen.getByTestId('listen-bead-1').props.accessibilityState.selected).toBe(true);
  });

  describe.each([[false, [6, 5, 4, 3, 2, 1], 2], [true, [1, 2, 3, 4, 5, 6], 3]])('bead strip, right-to-left interface: %s', (rtl, order, slotOfAyah4) => {
    let jumps: jest.SpyInstance;
    beforeEach(() => {
      jest.replaceProperty(I18nManager, 'isRTL', rtl);
      jumps = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => undefined);
    });
    afterEach(() => jest.restoreAllMocks());

    it('lists the ayahs so ayah 1 is on the right, without an inverted list', async () => {
      await render(wrap(<ListenScreen />));
      const strip = screen.getByTestId('listen-beads');
      expect(strip.props.inverted).toBeFalsy();
      expect(strip.props.data.map((v: Verse) => v.verseNumber)).toEqual(order);
    });

    it('a bead still plays its own ayah and the strip follows it', async () => {
      await render(wrap(<ListenScreen />));
      expect(jumps).toHaveBeenLastCalledWith({ index: rtl ? 0 : 5, viewPosition: 0.5, animated: false });
      await act(async () => {
        fireEvent.press(screen.getByTestId('listen-bead-4'));
      });
      expect(usePlayer.getState().verseKey).toBe('7:4');
      expect(screen.getByTestId('listen-bead-4').props.accessibilityState.selected).toBe(true);
      expect(jumps).toHaveBeenLastCalledWith({ index: slotOfAyah4, viewPosition: 0.5, animated: true });
    });

    it('the words of the ayah stay right to left', async () => {
      await render(wrap(<ListenScreen />));
      expect(StyleSheet.flatten(screen.getByText('w1').parent!.parent!.props.style)).toMatchObject({ direction: 'ltr', flexDirection: 'row-reverse' });
    });
  });

  it('a bead starts the recitation at its ayah and the stage follows', async () => {
    await render(wrap(<ListenScreen />));
    await act(async () => {
      fireEvent.press(screen.getByTestId('listen-bead-4'));
    });
    expect(usePlayer.getState().verseKey).toBe('7:4');
    expect(usePlayer.getState().range).toEqual({ first: 3, last: 5 });
    expect(screen.getByText('w4')).toBeTruthy();
    expect(screen.getByTestId('listen-bead-4').props.accessibilityState.selected).toBe(true);
  });

  it('next and previous move one ayah and keep the range being played', async () => {
    await render(wrap(<ListenScreen />));
    await act(async () => {
      fireEvent.press(screen.getByTestId('listen-bead-2'));
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('listen-next'));
    });
    expect(usePlayer.getState().verseKey).toBe('7:3');
    expect(usePlayer.getState().range).toEqual({ first: 1, last: 5 });
    await act(async () => {
      fireEvent.press(screen.getByTestId('listen-previous'));
    });
    expect(usePlayer.getState().verseKey).toBe('7:2');
    expect(usePlayer.getState().range).toEqual({ first: 1, last: 5 });
    expect(usePlayRange.getState().range).toBeNull();
  });

  it('previous is off at the first ayah and next at the last', async () => {
    await render(wrap(<ListenScreen />));
    expect(screen.getByTestId('listen-previous').props.accessibilityState.disabled).toBe(true);
    await act(async () => {
      fireEvent.press(screen.getByTestId('listen-bead-6'));
    });
    expect(screen.getByTestId('listen-next').props.accessibilityState.disabled).toBe(true);
  });

  it('repeat and speed step through their choices', async () => {
    await render(wrap(<ListenScreen />));
    await act(async () => {
      fireEvent.press(screen.getByTestId('listen-repeat'));
    });
    expect(usePlayback.getState().prefsFor('L1').repeatAyah).toBe(2);
    await act(async () => {
      fireEvent.press(screen.getByTestId('listen-speed'));
    });
    expect(usePlayback.getState().prefsFor('L1').rate).toBe(1.25);
  });

  it('hides speed when the reciter cannot change it', async () => {
    usePlayer.setState({ canSetRate: false });
    await render(wrap(<ListenScreen />));
    expect(screen.queryByTestId('listen-speed')).toBeNull();
  });

  it('the rows open the reciter list and the full options, and the play button plays', async () => {
    await render(wrap(<ListenScreen />));
    expect(screen.getByLabelText(`${copy.reciter}: Mishari Alafasy`)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('listen-reciter'));
    expect(router.push).toHaveBeenLastCalledWith('/reader/reciter');
    await fireEvent.press(screen.getByTestId('listen-range'));
    expect(router.push).toHaveBeenLastCalledWith('/reader/playback');
    await act(async () => {
      fireEvent.press(screen.getByTestId('listen-play'));
    });
    expect(usePlayer.getState().chapter).toBe(7);
    await fireEvent.press(screen.getByTestId('listen-close'));
    expect(router.back).toHaveBeenCalled();
  });

  it('a jump out of a custom range plays on from there, and the button still pauses', async () => {
    usePlayRange.getState().setCustom({ first: 1, last: 2 });
    usePlayRange.getState().choose('custom');
    await render(wrap(<ListenScreen />));
    await act(async () => {
      fireEvent.press(screen.getByTestId('listen-bead-2'));
    });
    expect(usePlayer.getState().range).toEqual({ first: 1, last: 2 });
    await act(async () => {
      fireEvent.press(screen.getByTestId('listen-bead-5'));
    });
    expect(usePlayer.getState().verseKey).toBe('7:5');
    expect(usePlayer.getState().range).toEqual({ first: 4, last: 5 });
    expect(usePlayRange.getState().range).toBe('from');
    expect(screen.getByLabelText(`${copy.playRange}: ${copy.playFromAyah}`)).toBeTruthy();
    expect(screen.getByTestId('listen-play').props.accessibilityLabel).toBe(copy.pause);
    await act(async () => {
      fireEvent.press(screen.getByTestId('listen-play'));
    });
    expect(usePlayer.getState().verseKey).toBe('7:5');
    expect(usePlayer.getState().playing).toBe(false);
  });

  it('shows a speed set in the full options and steps on from it', async () => {
    usePlayback.getState().setPrefs('L1', { rate: 2 });
    await render(wrap(<ListenScreen />));
    expect(screen.getByText('2×')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByTestId('listen-speed'));
    });
    expect(usePlayback.getState().prefsFor('L1').rate).toBe(0.5);
  });

  it('repeat and speed are off for a guest', async () => {
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await render(wrap(<ListenScreen />));
    expect(screen.getByTestId('listen-repeat').props.accessibilityState.disabled).toBe(true);
    expect(screen.getByTestId('listen-speed').props.accessibilityState.disabled).toBe(true);
  });

  it('follows the recitation into the next surah', async () => {
    await render(wrap(<ListenScreen />));
    await act(async () => {
      fireEvent.press(screen.getByTestId('listen-bead-2'));
    });
    await act(async () => {
      usePlayer.setState({ chapter: 8, verseKey: '8:1', range: { first: 0, last: 74 } });
    });
    expect(usePlayRange.getState().chapter).toBe(8);
    expect(useVerses).toHaveBeenLastCalledWith(8, 20);
  });
});
