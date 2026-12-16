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
import { PlaybackSheetSwift } from '../swift/PlaybackSheetSwift';
import { ReciterSheetSwift } from '../swift/ReciterSheetSwift';
import { reciterText } from '../reciterText';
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
  useReaderSettings.setState({ layout: 'mushaf', reciterId: 7, reciterKind: 'ayah', reciterSource: 'qf', translationId: 20, fontScale: 1, showTranslation: true });
  (router.push as jest.Mock).mockClear();
  (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
  (useChapters as jest.Mock).mockReturnValue({ data: [chapter], isLoading: false, error: null, refetch: jest.fn() });
  (useVerses as jest.Mock).mockReturnValue({ data: verses, isLoading: false, error: null, refetch: jest.fn() });
  (useRecitation as jest.Mock).mockReturnValue({ data: recitation, error: null, refetch: jest.fn() });
  (useReciters as jest.Mock).mockReturnValue({ data: reciters, isLoading: false, error: null, refetch: jest.fn() });
});


const chips = (label: string) => screen.getByTestId(`chips-${label}`);
const chip = (label: string, name: string) => within(chips(label)).getByRole('button', { name });
const selected = (el: { props: { modifiers?: { $type: string; params: unknown[] }[] } }) =>
  (el.props.modifiers ?? []).some((m) => m.$type === 'accessibilityAddTraits' && (m.params[0] as string[]).includes('isSelected'));

const inOrder = (labels: string[]) => {
  const tree = JSON.stringify(screen.toJSON());
  const at = labels.map((l) => tree.indexOf(JSON.stringify(l)));
  expect(at.every((i) => i >= 0)).toBe(true);
  expect([...at].sort((a, b) => a - b)).toEqual(at);
};

describe('Listen and Reciter sheets in the new layout (PlaybackSheetSwift)', () => {
  it('the sheet is titled Listen with the surah subtitle', async () => {
    await render(wrap(<PlaybackSheetSwift />));
    expect(screen.getByText(copy.listen)).toBeTruthy();
    expect(screen.getByText(copy.listenSubtitle("Al-A'raf"))).toBeTruthy();
  });

  it('the subtitle is left out when the surah is not known', async () => {
    (useChapters as jest.Mock).mockReturnValue({ data: undefined });
    await render(wrap(<PlaybackSheetSwift />));
    expect(screen.getByText(copy.listen)).toBeTruthy();
    expect(screen.queryByText(copy.listenSubtitle("Al-A'raf"))).toBeNull();
  });

  it('order: Reciter, Play, Playback speed, Repeat each ayah, Repeat the range, English translation audio, When surah finishes, Sleep timer', async () => {
    await render(wrap(<PlaybackSheetSwift />));
    inOrder([copy.listen, 'Reciter, Mishari Alafasy', copy.playRange, copy.playbackSpeed, copy.repeatEachAyah, copy.repeatTheRange, copy.translationAudio, copy.autoAdvanceSurah, copy.sleepTimer]);
  });

  it('the reciter sheet has the title Reciters and says to tap a name', async () => {
    await render(wrap(<ReciterSheetSwift />));
    expect(screen.getByText(reciterText.title)).toBeTruthy();
    expect(screen.getByText(reciterText.tapToSwitch)).toBeTruthy();
  });
});

describe('playback sheet in SwiftUI', () => {
  it('names where the recitation is, with its page', async () => {
    await act(async () => usePlayer.getState().playChapter(7, recitation, '7:4'));
    await render(wrap(<PlaybackSheetSwift />));
    expect(screen.getByTestId('swift-sheet-scroll')).toBeTruthy();
    expect(screen.getByText("Currently on: Surah Al-A'raf, ayah 4 · Page 152")).toBeTruthy();
  });

  it('the reciter row shows the saved reciter and opens the list', async () => {
    await render(wrap(<PlaybackSheetSwift />));
    await fireEvent.press(screen.getByRole('button', { name: 'Reciter, Mishari Alafasy' }));
    expect(router.push).toHaveBeenCalledWith('/reader/reciter');
  });

  it('offers the seven ranges, the whole surah chosen at first', async () => {
    await render(wrap(<PlaybackSheetSwift />));
    const names = within(chips('Play')).getAllByRole('button').map((b) => b.props.accessibilityLabel);
    expect(names).toEqual(['This ayah', 'From this ayah', 'This page', 'To the end of this hizb', 'To the end of this juz', 'Whole surah', 'Custom range']);
    expect(selected(chip('Play', 'Whole surah'))).toBe(true);
  });

  it('"This page" while paused re-scopes to the page the recitation is on', async () => {
    await act(async () => usePlayer.getState().playChapter(7, recitation, '7:4'));
    await act(async () => usePlayer.getState().pause());
    await render(wrap(<PlaybackSheetSwift />));
    await fireEvent.press(chip('Play', 'This page'));
    expect(usePlayer.getState().range).toEqual({ first: 2, last: 4 });
  });

  it('a custom range clamps its steppers and plays from its first ayah to its last', async () => {
    await render(wrap(<PlaybackSheetSwift />));
    await fireEvent.press(chip('Play', 'Custom range'));
    expect(screen.getByText('From ayah 1')).toBeTruthy();
    expect(screen.getByText('To ayah 6')).toBeTruthy();
    for (let i = 0; i < 3; i++) await fireEvent.press(screen.getByRole('button', { name: 'Increase from ayah' }));
    for (let i = 0; i < 4; i++) await fireEvent.press(screen.getByRole('button', { name: 'Decrease to ayah' }));
    expect(screen.getByText('From ayah 4')).toBeTruthy();
    expect(screen.getByText('To ayah 4')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Increase to ayah' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Play' }));
    expect(usePlayer.getState().range).toEqual({ first: 3, last: 4 });
    expect(usePlayer.getState().verseKey).toBe('7:4');
  });

  it('the speed slider and its chips move together', async () => {
    await render(wrap(<PlaybackSheetSwift />));
    await fireEvent.press(chip('Speed', '1.5×'));
    expect(usePlayback.getState().prefsFor('L1').rate).toBe(1.5);
    expect(screen.getByRole('adjustable', { name: 'Playback speed' }).props.accessibilityValue).toEqual({ text: '1.5×' });
    await fireEvent(screen.getByRole('adjustable', { name: 'Playback speed' }), 'valueChange', 0.5);
    expect(selected(chip('Speed', '0.5×'))).toBe(true);
  });

  it('hides the speed controls when the engine cannot change speed, and keeps the repeat rows', async () => {
    usePlayer.setState({ canSetRate: false });
    await render(wrap(<PlaybackSheetSwift />));
    expect(screen.queryByRole('adjustable', { name: 'Playback speed' })).toBeNull();
    expect(screen.queryByTestId('chips-Speed')).toBeNull();
    expect(chips('Repeat each ayah')).toBeTruthy();
    expect(chips('Repeat the range')).toBeTruthy();
  });

  it('the primary button pauses while this chapter plays', async () => {
    await act(async () => usePlayer.getState().playChapter(7, recitation));
    await render(wrap(<PlaybackSheetSwift />));
    await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
    expect(usePlayer.getState().playing).toBe(false);
  });
});

describe('reciter sheet in SwiftUI', () => {
  it('searches the whole catalog by name, ignoring case and vowels, and says when nothing matches', async () => {
    await render(wrap(<ReciterSheetSwift />));
    expect(screen.getByText('Ahmad Al-Ajmy')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('reciter-search-swift'), 'AJMY');
    expect(screen.getByRole('button', { name: /^Ahmad Al-Ajmy/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Abdullah Basfar/ })).toBeNull();
    await fireEvent.changeText(screen.getByTestId('reciter-search-swift'), 'zzz');
    expect(screen.getByText(reciterText.noMatch)).toBeTruthy();
  });

  it('saves an mp3quran.net reciter as whole-surah audio from that source', async () => {
    await render(wrap(<ReciterSheetSwift />));
    await fireEvent.press(screen.getByRole('button', { name: /^Ahmad Al-Ajmy, Murattal · / }));
    expect(useReaderSettings.getState()).toMatchObject({ reciterId: 5, reciterKind: 'chapter', reciterSource: 'mp3quran' });
  });

  it('keeps the saved reciter in view above the long list, also during a search', async () => {
    await render(wrap(<ReciterSheetSwift />));
    expect(within(screen.getByTestId('reciter-current')).getByText('Mishari Alafasy')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('reciter-search-swift'), 'basfar');
    expect(within(screen.getByTestId('reciter-current')).getByText(reciterText.readingForYou)).toBeTruthy();
  });

  it('marks the saved reciter; choosing another stops playback and saves it', async () => {
    await act(async () => usePlayer.getState().playChapter(7, recitation));
    await render(wrap(<ReciterSheetSwift />));
    expect(selected(screen.getByRole('button', { name: /^Mishari Alafasy, / }))).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: /^AbdulBaset AbdulSamad, Murattal/ }));
    expect(useReaderSettings.getState().reciterId).toBe(2);
    expect(usePlayer.getState().verseKey).toBeNull();
  });

  it('labels full-surah recordings and saves the chapter kind', async () => {
    await render(wrap(<ReciterSheetSwift />));
    const bandar = screen.getByRole('button', { name: /^Bandar Baleela, Murattal · / });
    expect(bandar).toBeTruthy();
    await fireEvent.press(bandar);
    expect(useReaderSettings.getState()).toMatchObject({ reciterId: 160, reciterKind: 'chapter' });
  });

  it('attributes and persists the external source with its string ID', async () => {
    await render(wrap(<ReciterSheetSwift />));
    const option = screen.getByRole('button', {
      name: /^Abdullah Basfar, /,
    });
    expect(option).toBeTruthy();
    await fireEvent.press(option);
    expect(useReaderSettings.getState()).toMatchObject({
      reciterId: 'ar.abdullahbasfar',
      reciterSource: 'alquranCloud',
    });
    // Credits live on the About & credits page in Settings, not in the sheet.
    expect(screen.queryByText(/Recitations remain copyrighted/)).toBeNull();
  });

  it('shows a loading view, then an error with retry', async () => {
    (useReciters as jest.Mock).mockReturnValue({ data: undefined, isLoading: true, error: null, refetch: jest.fn() });
    await render(wrap(<ReciterSheetSwift />));
    expect(screen.getByRole('progressbar', { name: 'Loading' })).toBeTruthy();
    await screen.unmount();
    const refetch = jest.fn();
    (useReciters as jest.Mock).mockReturnValue({ data: undefined, isLoading: false, error: new Error('Offline'), refetch });
    await render(wrap(<ReciterSheetSwift />));
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalled();
  });
});
