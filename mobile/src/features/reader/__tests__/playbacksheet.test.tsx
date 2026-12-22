import type { ReactElement } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useActiveLearnerId, useChapters, useRecitation, useReciters, useVerses } from '../../../api/queries';
import type { AyahAudio, Chapter, Verse } from '../../../api/types';
import type { AudioEngine } from '../../../audio/engine';
import { setEngine, usePlayer } from '../../../audio/player';
import { usePlayback } from '../../../state/playback';
import { usePlayRange } from '../../../state/playRange';
import { PlaybackSheet } from '../PlaybackSheet';
import { ReciterSheet } from '../ReciterSheet';
import { reciterText } from '../reciterText';
import { copy } from '../../../copy';
import { ReaderSettingsSheet } from '../ReaderSettingsSheet';
import { useReaderSettings } from '../readerSettings';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn(), warn: jest.fn() } }));
jest.mock('../../../api/queries', () => ({
  useVerseRange: () => ({ data: undefined }),
  useActiveLearnerId: jest.fn(),
  useChapters: jest.fn(),
  useRecitation: jest.fn(),
  useReciters: jest.fn(),
  useVerses: jest.fn(() => ({ data: undefined })),
  useVerseByKey: jest.fn(() => ({ data: undefined })),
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
const verses = pages.map((pageNumber, i) => ({ verseKey: `7:${i + 1}`, verseNumber: i + 1, pageNumber, words: [], translations: [] }) as unknown as Verse);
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

const groups = (name: string) => screen.queryAllByLabelText(name).filter((g) => g.props.accessibilityRole === 'radiogroup');
const group = (name: string) => {
  const found = groups(name);
  expect(found).toHaveLength(1);
  return found[0];
};
const hasGroup = (name: string) => groups(name).length > 0;

const inOrder = (labels: string[]) => {
  const tree = JSON.stringify(screen.toJSON());
  const at = labels.map((l) => tree.indexOf(JSON.stringify(l)));
  expect(at.every((i) => i >= 0)).toBe(true);
  expect([...at].sort((a, b) => a - b)).toEqual(at);
};

describe('Listen and Reciter sheets in the new layout (PlaybackSheet)', () => {
  it('the sheet is titled Listen with the surah subtitle', async () => {
    await render(wrap(<PlaybackSheet />));
    expect(screen.getByText(copy.listen)).toBeTruthy();
    expect(screen.getByText(copy.listenSubtitle("Al-A'raf"))).toBeTruthy();
  });

  it('the subtitle is left out when the surah is not known', async () => {
    (useChapters as jest.Mock).mockReturnValue({ data: undefined });
    await render(wrap(<PlaybackSheet />));
    expect(screen.getByText(copy.listen)).toBeTruthy();
    expect(screen.queryByText(copy.listenSubtitle("Al-A'raf"))).toBeNull();
  });

  it('order: Reciter, Play, Playback speed, Repeat each ayah, Repeat the range, English translation audio, When surah finishes, Sleep timer', async () => {
    await render(wrap(<PlaybackSheet />));
    inOrder([copy.listen, 'Reciter, Mishari Alafasy', copy.playRange, copy.playbackSpeed, copy.repeatEachAyah, copy.repeatTheRange, copy.translationAudio, copy.autoAdvanceSurah, copy.sleepTimer]);
  });

  it('the reciter sheet has the title Reciters and says to tap a name', async () => {
    await render(wrap(<ReciterSheet />));
    expect(screen.getByText(reciterText.title)).toBeTruthy();
    expect(screen.getByText(reciterText.tapToSwitch)).toBeTruthy();
  });
});

describe('playback sheet', () => {
  it('searches the whole catalog by name, ignoring case and vowels, and says when nothing matches', async () => {
    await render(wrap(<ReciterSheet />));
    expect(screen.getByText('Ahmad Al-Ajmy')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('reciter-search'), 'AJMY');
    expect(screen.getByRole('radio', { name: /^Ahmad Al-Ajmy/ })).toBeTruthy();
    expect(screen.queryByRole('radio', { name: /^Abdullah Basfar/ })).toBeNull();
    await fireEvent.changeText(screen.getByTestId('reciter-search'), 'zzz');
    expect(screen.getByText(reciterText.noMatch)).toBeTruthy();
  });

  it('saves an mp3quran.net reciter as whole-surah audio from that source', async () => {
    await render(wrap(<ReciterSheet />));
    await fireEvent.press(screen.getByRole('radio', { name: /^Ahmad Al-Ajmy, Murattal · / }));
    expect(useReaderSettings.getState()).toMatchObject({ reciterId: 5, reciterKind: 'chapter', reciterSource: 'mp3quran' });
  });

  it('keeps the saved reciter in view above the long list, also during a search', async () => {
    await render(wrap(<ReciterSheet />));
    expect(within(screen.getByTestId('reciter-current')).getByText('Mishari Alafasy')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('reciter-search'), 'basfar');
    expect(within(screen.getByTestId('reciter-current')).getByText(reciterText.readingForYou)).toBeTruthy();
  });

  it('names where the recitation is, with its page', async () => {
    await act(async () => usePlayer.getState().playChapter(7, recitation, '7:4'));
    await render(wrap(<PlaybackSheet />));
    expect(screen.getByText("Currently on: Surah Al-A'raf, ayah 4 · Page 152")).toBeTruthy();
  });

  it('names the surah alone when nothing is playing', async () => {
    await render(wrap(<PlaybackSheet />));
    expect(screen.getByText("Currently on: Surah Al-A'raf")).toBeTruthy();
  });

  it('the reciter is a button showing the saved reciter and opening the list', async () => {
    await render(wrap(<PlaybackSheet />));
    await fireEvent.press(screen.getByRole('button', { name: 'Reciter, Mishari Alafasy' }));
    expect(router.push).toHaveBeenCalledWith('/reader/reciter');
  });

  it('shows the four QF full-surah choices and saves the chapter-reciter kind', async () => {
    await render(wrap(<ReciterSheet />));
    const radioLabels = screen.getAllByRole('radio').map((radio) => radio.props.accessibilityLabel as string);
    for (const name of [
      'Bandar Baleela',
      'Maher al-Muaiqly',
      'Muhammad Siddiq al-Minshawi(with kids)',
      'Mishari Rashid al-`Afasy Streaming',
    ]) {
      expect(radioLabels.some((label) => label.startsWith(`${name}, `))).toBe(true);
    }

    await fireEvent.press(screen.getByRole('radio', { name: /^Bandar Baleela, Murattal · / }));
    expect(useReaderSettings.getState()).toMatchObject({ reciterId: 160, reciterKind: 'chapter' });
  });

  it('offers only word-timed reciters in Word by word, and keeps that pick apart from the Mushaf one', async () => {
    useReaderSettings.getState().setLayout('wordByWord');
    await render(wrap(<ReciterSheet />));
    expect(screen.getByText(copy.reciterWordTimedSubtitle)).toBeTruthy();
    expect(screen.queryByRole('radio', { name: /^Abdullah Basfar, / })).toBeNull();
    expect(screen.getByRole('radio', { name: /^Bandar Baleela, Murattal · / })).toBeTruthy();
  });

  it('attributes and saves an external reciter with a source-qualified string ID', async () => {
    await render(wrap(<ReciterSheet />));
    const option = screen.getByRole('radio', {
      name: /^Abdullah Basfar, /,
    });
    expect(option).toBeTruthy();
    await fireEvent.press(option);
    expect(useReaderSettings.getState()).toMatchObject({
      reciterId: 'ar.abdullahbasfar',
      reciterKind: 'ayah',
      reciterSource: 'alquranCloud',
    });
    // Credits live on the About & credits page in Settings, not in the sheet.
    expect(screen.queryByText(/Recitations remain copyrighted/)).toBeNull();
  });

  it('offers this ayah, from this ayah, this page, to the end of the hizb or juz, the whole surah and a custom range', async () => {
    await render(wrap(<PlaybackSheet />));
    const labels = within(group('Play')).getAllByRole('radio').map((o) => o.props.accessibilityLabel ?? within(o).getByText(/./).props.children);
    expect(labels).toEqual(['This ayah', 'From this ayah', 'This page', 'To the end of this hizb', 'To the end of this juz', 'Whole surah', 'Custom range']);
  });

  it('"This page" then Play plays only the ayahs of the page the recitation is on', async () => {
    await act(async () => usePlayer.getState().playChapter(7, recitation, '7:4'));
    await act(async () => usePlayer.getState().pause());
    await render(wrap(<PlaybackSheet />));
    await fireEvent.press(within(group('Play')).getByRole('radio', { name: 'This page' }));
    expect(usePlayer.getState().range).toEqual({ first: 2, last: 4 });
  });

  it('a custom range plays from its first ayah to its last', async () => {
    await render(wrap(<PlaybackSheet />));
    await fireEvent.press(within(group('Play')).getByRole('radio', { name: 'Custom range' }));
    const from = () => screen.getByRole('adjustable', { name: 'From ayah' });
    const to = () => screen.getByRole('adjustable', { name: 'To ayah' });
    expect(from().props.accessibilityValue).toEqual({ text: '1' });
    expect(to().props.accessibilityValue).toEqual({ text: '6' });
    for (let i = 0; i < 3; i++) await fireEvent.press(screen.getByRole('button', { name: 'Increase from ayah' }));
    for (let i = 0; i < 2; i++) await fireEvent.press(screen.getByRole('button', { name: 'Decrease to ayah' }));
    expect(from().props.accessibilityValue).toEqual({ text: '4' });
    expect(to().props.accessibilityValue).toEqual({ text: '4' });
    await fireEvent.press(screen.getByRole('button', { name: 'Increase from ayah' }));
    expect(from().props.accessibilityValue).toEqual({ text: '4' });
    await fireEvent.press(screen.getByRole('button', { name: 'Decrease to ayah' }));
    expect(to().props.accessibilityValue).toEqual({ text: '4' });
    await fireEvent.press(screen.getByRole('button', { name: 'Increase to ayah' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Play' }));
    expect(usePlayer.getState().range).toEqual({ first: 3, last: 4 });
    expect(usePlayer.getState().verseKey).toBe('7:4');
  });

  it('the primary button pauses while this chapter plays', async () => {
    await act(async () => usePlayer.getState().playChapter(7, recitation));
    await render(wrap(<PlaybackSheet />));
    await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
    expect(usePlayer.getState().playing).toBe(false);
  });

  it('the speed slider and its chips move together', async () => {
    await render(wrap(<PlaybackSheet />));
    await fireEvent.press(within(group('Speed')).getByRole('radio', { name: '1.5×' }));
    expect(usePlayback.getState().prefsFor('L1').rate).toBe(1.5);
    expect(screen.getByRole('adjustable', { name: 'Playback speed' }).props.accessibilityValue).toEqual({ text: '1.5×' });
    await fireEvent(screen.getByRole('adjustable', { name: 'Playback speed' }), 'valueChange', 0.5);
    expect(usePlayback.getState().prefsFor('L1').rate).toBe(0.5);
    expect(within(group('Speed')).getByRole('radio', { name: '0.5×' }).props.accessibilityState).toMatchObject({ selected: true });
  });

  it('hides the speed controls when the engine cannot change speed', async () => {
    usePlayer.setState({ canSetRate: false });
    await render(wrap(<PlaybackSheet />));
    expect(screen.queryByRole('adjustable', { name: 'Playback speed' })).toBeNull();
    expect(hasGroup('Speed')).toBe(false);
  });

  it('keeps the repeat section', async () => {
    await render(wrap(<PlaybackSheet />));
    expect(group('Repeat each ayah')).toBeTruthy();
    expect(group('Repeat the range')).toBeTruthy();
  });

  it('offers auto-advance to next surah and sleep timer controls', async () => {
    const { useSleepTimer } = require('../../../audio/sleepTimer');
    useSleepTimer.getState().clear();
    await render(wrap(<PlaybackSheet />));

    const autoAdvance = group('When surah finishes');
    expect(within(autoAdvance).getByRole('radio', { name: 'Stop at end' }).props.accessibilityState).toMatchObject({ selected: true });
    await fireEvent.press(within(autoAdvance).getByRole('radio', { name: 'Next surah' }));
    expect(usePlayback.getState().prefsFor('L1').autoAdvance).toBe(true);

    const sleep = group('Sleep timer');
    await fireEvent.press(within(sleep).getByRole('radio', { name: '15 min' }));
    expect(useSleepTimer.getState().option).toBe(15);
    expect(screen.getByTestId('sleep-timer-countdown')).toBeTruthy();
    await act(async () => useSleepTimer.getState().clear());
  });
});

describe('reader settings sheet after the split', () => {
  it('keeps text size and the translation switch, and no playback controls', async () => {
    await render(wrap(<ReaderSettingsSheet />));
    expect(screen.getByRole('button', { name: 'Larger text' })).toBeTruthy();
    await fireEvent.press(screen.getByTestId('settings-tab-meaning'));
    expect(screen.getByRole('switch', { name: 'Show translation' })).toBeTruthy();
    for (const name of ['Play', 'Speed', 'Repeat each ayah']) expect(hasGroup(name)).toBe(false);
    expect(screen.queryByText('AbdulBaset AbdulSamad')).toBeNull();
  });
});
