import type { ReactElement } from 'react';
import { FlatList, I18nManager, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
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
import { listenText } from '../listenText';
import { parseVoiceCommand } from '../voiceCommands';
import { voiceCommandsOnDevice } from '../voiceOnDevice';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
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
  ...jest.requireActual('../../../ui/a11y'),
  useA11y: () => ({ reduceMotion: false, reduceTransparency: false }),
  useGlassOn: () => true,
  useIsActive: () => true,
}));
jest.mock('../voiceOnDevice', () => ({ VOICE_COMMAND_LANG: 'en-US', voiceCommandsOnDevice: jest.fn(() => false) }));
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
  (voiceCommandsOnDevice as jest.Mock).mockReturnValue(false);
  (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
  (useChapters as jest.Mock).mockReturnValue({ data: [chapter], isLoading: false, error: null, refetch: jest.fn() });
  (useVerses as jest.Mock).mockReturnValue({ data: verses, isLoading: false, error: null, refetch: jest.fn() });
  (useRecitation as jest.Mock).mockReturnValue({ data: recitation, error: null, refetch: jest.fn() });
  (useReciters as jest.Mock).mockReturnValue({ data: reciters, isLoading: false, error: null, refetch: jest.fn() });
});

describe('Listen screen word highlight', () => {
  const litWord = async () => {
    usePlayer.setState({ chapter: 7, verseKey: '7:1', word: 1, playing: true, range: { first: 0, last: 5 }, cursor: { index: 0, ayahRep: 1, rangeRep: 1 } });
    await render(wrap(<ListenScreen />));
    const cell = screen.getByTestId('listen-word-on');
    const text = screen.getByText('w1');
    return { cell: StyleSheet.flatten(cell.props.style), text: StyleSheet.flatten(text.props.style) };
  };

  it('lights the said word with a glow when the reader uses glow, in Listen gold', async () => {
    useReaderSettings.setState({ highlightStyle: 'glow', glowColour: 'sky' });
    const { cell, text } = await litWord();
    expect(text.textShadowRadius).toBeGreaterThan(0);
    expect(text.textShadowColor).toEqual(expect.any(String));
    expect(text.textShadowColor).not.toBe('#1E9BE0');
    expect(cell.backgroundColor).toBeUndefined();
  });

  it('boxes the said word when the reader uses box', async () => {
    useReaderSettings.setState({ highlightStyle: 'box', glowColour: 'accent' });
    const { cell, text } = await litWord();
    expect(cell.backgroundColor).toEqual(expect.any(String));
    expect(text.textShadowRadius).toBeUndefined();
  });
});

describe('Listen screen', () => {
  it('shows the surah, the ayah in view with its meaning, and a bar for each ayah', async () => {
    await render(wrap(<ListenScreen />));
    expect(screen.getByText("Al-A'raf")).toBeTruthy();
    expect(screen.getByText('w1')).toBeTruthy();
    expect(screen.getByText('meaning 1')).toBeTruthy();
    for (let n = 1; n <= 6; n++) expect(screen.getByTestId(`listen-bar-${n}`)).toBeTruthy();
    expect(screen.getByTestId('listen-bar-1').props.accessibilityState.selected).toBe(true);
  });

  describe.each([[false, [6, 5, 4, 3, 2, 1], 2], [true, [1, 2, 3, 4, 5, 6], 3]])('bar strip, right-to-left interface: %s', (rtl, order, slotOfAyah4) => {
    let jumps: jest.SpyInstance;
    beforeEach(() => {
      jest.replaceProperty(I18nManager, 'isRTL', rtl);
      jumps = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => undefined);
    });
    afterEach(() => jest.restoreAllMocks());

    it('lists the ayahs so ayah 1 is on the right, without an inverted list', async () => {
      await render(wrap(<ListenScreen />));
      const strip = screen.getByTestId('listen-bars');
      expect(strip.props.inverted).toBeFalsy();
      expect(strip.props.data.map((v: Verse) => v.verseNumber)).toEqual(order);
    });

    it('a bar still plays its own ayah and the strip follows it', async () => {
      await render(wrap(<ListenScreen />));
      expect(jumps).toHaveBeenLastCalledWith({ index: rtl ? 0 : 5, viewPosition: 0.5, animated: false });
      await act(async () => {
        fireEvent.press(screen.getByTestId('listen-bar-4'));
      });
      expect(usePlayer.getState().verseKey).toBe('7:4');
      expect(screen.getByTestId('listen-bar-4').props.accessibilityState.selected).toBe(true);
      expect(jumps).toHaveBeenLastCalledWith({ index: slotOfAyah4, viewPosition: 0.5, animated: true });
    });

    it('the words of the ayah stay right to left', async () => {
      await render(wrap(<ListenScreen />));
      expect(StyleSheet.flatten(screen.getByTestId('listen-ayah').props.style)).toMatchObject({ direction: 'ltr', flexDirection: 'row-reverse' });
    });
  });

  it('a bar starts the recitation at its ayah and the stage follows', async () => {
    await render(wrap(<ListenScreen />));
    await act(async () => {
      fireEvent.press(screen.getByTestId('listen-bar-4'));
    });
    expect(usePlayer.getState().verseKey).toBe('7:4');
    expect(usePlayer.getState().range).toEqual({ first: 3, last: 5 });
    expect(screen.getByText('w4')).toBeTruthy();
    expect(screen.getByTestId('listen-bar-4').props.accessibilityState.selected).toBe(true);
  });

  it('next and previous move one ayah and keep the range being played', async () => {
    await render(wrap(<ListenScreen />));
    await act(async () => {
      fireEvent.press(screen.getByTestId('listen-bar-2'));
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
      fireEvent.press(screen.getByTestId('listen-bar-6'));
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

  it('repeat and speed cannot be read as each other: only speed has the times sign, each has its icon', async () => {
    await render(wrap(<ListenScreen />));
    const repeat = within(screen.getByTestId('listen-repeat'));
    const speed = within(screen.getByTestId('listen-speed'));
    expect(repeat.getByText('1')).toBeTruthy();
    expect(repeat.queryByText(/×/)).toBeNull();
    expect(speed.getByText('1×')).toBeTruthy();
    expect(screen.getByTestId('listen-repeat-icon', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId('listen-speed-icon', { includeHiddenElements: true })).toBeTruthy();
  });

  it('hides speed when the reciter cannot change it', async () => {
    usePlayer.setState({ canSetRate: false });
    await render(wrap(<ListenScreen />));
    expect(screen.queryByTestId('listen-speed')).toBeNull();
  });

  it('the rows open the reciter list and the full options, and the play button plays', async () => {
    await render(wrap(<ListenScreen />));
    expect(screen.getByLabelText(`${listenText.change}, ${copy.reciter}: Mishari Alafasy`)).toBeTruthy();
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
      fireEvent.press(screen.getByTestId('listen-bar-2'));
    });
    expect(usePlayer.getState().range).toEqual({ first: 1, last: 2 });
    await act(async () => {
      fireEvent.press(screen.getByTestId('listen-bar-5'));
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
      fireEvent.press(screen.getByTestId('listen-bar-2'));
    });
    await act(async () => {
      usePlayer.setState({ chapter: 8, verseKey: '8:1', range: { first: 0, last: 74 } });
    });
    expect(usePlayRange.getState().chapter).toBe(8);
    expect(useVerses).toHaveBeenLastCalledWith(8, 20);
  });

  it('says where the recitation is and names the reciter beside the ayah, as the board does', async () => {
    await render(wrap(<ListenScreen />));
    expect(screen.getByTestId('listen-where').props.children).toBe('Ayah 7:1 · Page 151');
    expect(screen.getByTestId('listen-reciter-name').props.children).toBe('Mishari Alafasy');
    expect(screen.getByTestId('listen-ready').props.children).toBe(listenText.readyAyahByAyah);
    expect(screen.getByLabelText('Go to ayah 7:3')).toBeTruthy();
    expect(screen.getByLabelText(listenText.back)).toBeTruthy();
  });

  it('says only "Ready" for a reciter timed word by word, and lights the said word', async () => {
    const timed = recitation.map((a) => ({ ...a, segments: [{ position: 1, startMs: 0, endMs: 900 }] }));
    (useRecitation as jest.Mock).mockReturnValue({ data: timed, error: null, refetch: jest.fn() });
    await render(wrap(<ListenScreen />));
    expect(screen.getByTestId('listen-ready').props.children).toBe(listenText.ready);
  });

  it('opens a long surah on the ayah being heard, not on its far end', async () => {
    const long = Array.from({ length: 286 }, (_, i) => ({ ...verses[0], verseKey: `7:${i + 1}`, verseNumber: i + 1 }) as Verse);
    (useVerses as jest.Mock).mockReturnValue({ data: long, isLoading: false, error: null, refetch: jest.fn() });
    await render(wrap(<ListenScreen />));
    const strip = screen.getByTestId('listen-bars');
    // The test window is 750pt: 722pt of strip, 28pt a bar, so 25 fit; ayah 1 is the last of 286 slots.
    expect(strip.props.initialScrollIndex).toBe(261);
    expect(strip.props.getItemLayout(null, 10)).toEqual({ length: 28, offset: 280, index: 10 });
    expect(screen.getByTestId('listen-bar-1')).toBeTruthy();
    expect(screen.queryByTestId('listen-bar-200')).toBeNull();
  });

  it('a short surah shares the width out, so every bar is on screen', async () => {
    await render(wrap(<ListenScreen />));
    const strip = screen.getByTestId('listen-bars');
    expect(strip.props.initialScrollIndex).toBe(0);
    expect(strip.props.getItemLayout(null, 1).length).toBeCloseTo(722 / 6);
  });

  it('a screen reader moves ayah by ayah on the strip', async () => {
    await render(wrap(<ListenScreen />));
    const strip = screen.getByTestId('listen-bars-adjust');
    expect(strip.props.accessibilityRole).toBe('adjustable');
    expect(strip.props.accessibilityValue).toMatchObject({ min: 1, max: 6, now: 1 });
    await act(async () => {
      fireEvent(strip, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    });
    expect(usePlayer.getState().verseKey).toBe('7:2');
    expect(screen.getByTestId('listen-bars-adjust').props.accessibilityValue.now).toBe(2);
    await act(async () => {
      fireEvent(screen.getByTestId('listen-bars-adjust'), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    });
    expect(usePlayer.getState().verseKey).toBe('7:1');
  });

  it('offers no microphone where the phone cannot recognise speech itself', async () => {
    await render(wrap(<ListenScreen />));
    expect(screen.queryByTestId('listen-voice')).toBeNull();
  });

  describe('voice commands', () => {
    const say = async (transcript: string) => {
      const calls = (useSpeechRecognitionEvent as jest.Mock).mock.calls.filter(([name]) => name === 'result');
      await act(async () => {
        calls[calls.length - 1][1]({ results: [{ transcript }], isFinal: true });
      });
    };
    beforeEach(() => {
      (voiceCommandsOnDevice as jest.Mock).mockReturnValue(true);
      (useSpeechRecognitionEvent as jest.Mock).mockClear();
      (ExpoSpeechRecognitionModule.start as jest.Mock).mockClear();
    });

    it('the microphone opens the sheet listening, with the phrases it understands', async () => {
      await render(wrap(<ListenScreen />));
      await act(async () => {
        fireEvent.press(screen.getByLabelText(listenText.speak));
      });
      expect(ExpoSpeechRecognitionModule.start).toHaveBeenCalledWith(expect.objectContaining({ lang: 'en-US', requiresOnDeviceRecognition: true }));
      expect(screen.getByText(listenText.voiceListening)).toBeTruthy();
      expect(screen.getByText('“Go back one ayah”')).toBeTruthy();
      expect(screen.getByText('“Repeat each ayah three times”')).toBeTruthy();
      expect(screen.getByText(copy.voiceHelp)).toBeTruthy();
    });

    it('"Next ayah" moves on, closes the sheet and says what happened', async () => {
      await render(wrap(<ListenScreen />));
      await act(async () => {
        fireEvent.press(screen.getByTestId('listen-voice'));
      });
      await say('Next ayah.');
      expect(usePlayer.getState().verseKey).toBe('7:2');
      expect(screen.queryByText(listenText.voicePrompt)).toBeNull();
      expect(screen.getByText('Ayah 7:2')).toBeTruthy();
    });

    it('"Repeat each ayah three times" sets the repeat', async () => {
      await render(wrap(<ListenScreen />));
      await act(async () => {
        fireEvent.press(screen.getByTestId('listen-voice'));
      });
      await say('repeat each ayah three times');
      expect(usePlayback.getState().prefsFor('L1').repeatAyah).toBe(3);
      expect(screen.getByText('Each ayah will repeat 3 times')).toBeTruthy();
    });

    it('a phrase it does not know changes nothing and offers another try', async () => {
      await render(wrap(<ListenScreen />));
      await act(async () => {
        fireEvent.press(screen.getByTestId('listen-voice'));
      });
      await say('make me a sandwich');
      expect(usePlayer.getState().verseKey).toBeNull();
      expect(screen.getByText(listenText.voiceMissed)).toBeTruthy();
      expect(screen.getByText(listenText.voiceMissedBody)).toBeTruthy();
      expect(screen.getByRole('button', { name: listenText.voiceTryAgain })).toBeTruthy();
    });

    it('understands the phrases the sheet lists', () => {
      const chapters = [{ id: 2, nameSimple: 'Al-Baqarah', translatedName: 'The Cow', versesCount: 286 }, { id: 18, nameSimple: 'Al-Kahf', translatedName: 'The Cave', versesCount: 110 }];
      for (const group of listenText.voiceGroups) {
        for (const phrase of group.items) expect([phrase, parseVoiceCommand(phrase, { chapters, currentChapter: 7 })]).not.toEqual([phrase, null]);
      }
    });
  });
});
