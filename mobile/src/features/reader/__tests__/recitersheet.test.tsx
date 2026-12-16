import type { ReactElement } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { arabicName } from '../reciterNames';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useReciters } from '../../../api/queries';
import { queryClient } from '../../../api/queryClient';
import type { AudioEngine, EngineStatus } from '../../../audio/engine';
import { setEngine, usePlayer } from '../../../audio/player';
import { copy } from '../../../copy';
import { useReaderSettings } from '../readerSettings';
import { emptyLine, filterPeople, heroDetail, rowLine, stylesOf } from '../reciterBoard';
import { groupPeople } from '../reciterCatalog';
import { useReciterFavourites } from '../reciterFavourites';
import { SAMPLE_CAP_MS, sampleKey, setSampleEngine, useReciterSample } from '../reciterSample';
import { ReciterSheet } from '../ReciterSheet';
import { reciterText } from '../reciterText';
import { ReciterSheetSwift } from '../swift/ReciterSheetSwift';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn(), warn: jest.fn() } }));
jest.mock('../../../api/queries', () => ({ useReciters: jest.fn() }));
jest.mock('../../../api/recitationQuery', () => ({
  recitationQuery: (id: number | string, chapter: number, kind: string, source: string) => ({
    queryKey: ['sample-test', source, kind, String(id), chapter],
    staleTime: Infinity,
    queryFn: async () =>
      kind === 'chapter'
        ? [{ verseKey: '1:1', url: `chapter-${id}`, segments: [], startMs: 1000, endMs: 5000 }]
        : [{ verseKey: '1:1', url: `ayah-${id}`, segments: [] }],
  }),
}));
jest.mock('../../../ui/a11y', () => ({
  ...jest.requireActual('../../../ui/a11y'),
  useA11y: () => ({ reduceMotion: true, reduceTransparency: false }),
  useGlassOn: () => true,
  useIsActive: () => true,
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

type Fake = AudioEngine & { calls: string[]; emit: (s: Partial<EngineStatus>) => void };
const fake = (): Fake => {
  let listener: ((s: EngineStatus) => void) | null = null;
  const calls: string[] = [];
  return {
    calls,
    emit: (s) => listener?.({ positionMs: 0, playing: true, didJustFinish: false, error: null, ...s } as EngineStatus),
    load: async (url) => void calls.push(`load ${url}`),
    play: () => void calls.push('play'),
    pause: () => void calls.push('pause'),
    seekTo: async (ms) => void calls.push(`seek ${ms}`),
    setRate: () => undefined,
    onStatus: (cb) => {
      listener = cb;
      return () => { listener = null; };
    },
    release: () => void calls.push('release'),
    showOnLockScreen: () => undefined,
    hideFromLockScreen: () => undefined,
  };
};

const afasy = { id: 7, name: 'Mishari Alafasy', style: null, kind: 'ayah' as const, source: 'qf' as const };
const basit = { id: 2, name: 'AbdulBaset AbdulSamad', style: 'Murattal', kind: 'ayah' as const, source: 'qf' as const };
const basitMujawwad = { id: 51, name: 'AbdulBaset AbdulSamad', style: 'Almusshaf Al Mojawwad', kind: 'chapter' as const, source: 'mp3quran' as const };
const husary = { id: 12, name: 'Mahmoud Khalil Al-Husary', style: 'Muallim', kind: 'ayah' as const, source: 'qf' as const };
const ajmy = { id: 5, name: 'Ahmad Al-Ajmy', style: 'Murattal', kind: 'chapter' as const, source: 'mp3quran' as const };
const reciters = [afasy, basit, basitMujawwad, husary, ajmy];

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const wrap = (el: ReactElement) => <SafeAreaProvider initialMetrics={{ frame, insets }}>{el}</SafeAreaProvider>;
const flush = () => act(async () => { await new Promise((resolve) => setImmediate(resolve)); });

let engine: Fake;

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  queryClient.clear();
  engine = fake();
  setSampleEngine(engine);
  const chapterEngine = fake();
  setEngine(chapterEngine, fake());
  usePlayer.getState().stop();
  useReciterSample.setState({ key: null, sounding: false, failed: null });
  useReciterFavourites.setState({ keys: [] });
  useReaderSettings.setState({ layout: 'mushaf', reciterId: 7, reciterKind: 'ayah', reciterSource: 'qf' });
  (useReciters as jest.Mock).mockReturnValue({ data: reciters, isLoading: false, error: null, refetch: jest.fn() });
});

afterEach(() => {
  useReciterSample.getState().close();
  setSampleEngine(null);
});

describe('reciter list rules', () => {
  const people = groupPeople(reciters, '');
  const named = (list: { name: string }[]) => list.map((p) => p.name);

  it('filters by favourites and by style', () => {
    const ajmyKey = people.find((p) => p.name === 'Ahmad Al-Ajmy')!.key;
    expect(filterPeople(people, 'all', [])).toHaveLength(people.length);
    expect(named(filterPeople(people, 'favourites', [ajmyKey]))).toEqual(['Ahmad Al-Ajmy']);
    expect(filterPeople(people, 'favourites', [])).toEqual([]);
    expect(named(filterPeople(people, 'Muallim', []))).toEqual(['Mahmoud Khalil Al-Husary']);
    expect(named(filterPeople(people, 'Mujawwad', []))).toEqual(
      people.filter((p) => p.recordings.includes(basitMujawwad)).map((p) => p.name),
    );
  });

  it('names each style once and words the line under the current reciter as the board does', () => {
    expect(stylesOf({ key: 'k', name: 'n', arabic: null, recordings: [basit, basitMujawwad, { ...basit, id: 99 }] })).toEqual(['Murattal', 'Mujawwad']);
    expect(heroDetail(basitMujawwad).startsWith('Mujawwad, slow and melodic · ')).toBe(true);
    expect(heroDetail(husary).startsWith('Muallim, slow for learning · ')).toBe(true);
    expect([reciterText.followsWords, reciterText.followsAyahs, copy.reciterUntimed]).toContain(heroDetail(afasy));
  });

  it('words each row by how the text follows the voice, naming only the styles that are not Murattal', () => {
    const basitPerson = people.find((p) => p.recordings.includes(basitMujawwad))!;
    const ajmyPerson = people.find((p) => p.name === 'Ahmad Al-Ajmy')!;
    const timing = [copy.reciterTimedWords, copy.reciterTimedAyahs, copy.reciterUntimed];
    expect(timing).toContain(rowLine(ajmyPerson, ajmy));
    expect(rowLine(basitPerson, basit)).toMatch(/^Mujawwad · /);
    expect(timing).toContain(rowLine(basitPerson, basit).replace(/^Mujawwad · /, ''));
  });

  it('knows how Mansour al-Salemi is written in Arabic', () => {
    expect(arabicName({ id: 245, kind: 'chapter', source: 'mp3quran' })).toBe('منصور السالمي');
  });

  it('says why the list is empty', () => {
    expect(emptyLine('favourites', '  ')).toBe(reciterText.noFavourites);
    expect(emptyLine('favourites', 'x')).toBe(reciterText.noMatch);
    expect(emptyLine('all', '')).toBe(reciterText.noMatch);
  });

  it('keeps favourites on the device and drops what is not a key', async () => {
    useReciterFavourites.getState().toggle('person:a');
    useReciterFavourites.getState().toggle('person:b');
    useReciterFavourites.getState().toggle('person:a');
    expect(useReciterFavourites.getState().keys).toEqual(['person:b']);
    await flush();
    expect(JSON.parse((await AsyncStorage.getItem('jariya.reciter-favourites')) as string).state.keys).toEqual(['person:b']);
    await AsyncStorage.setItem('jariya.reciter-favourites', JSON.stringify({ state: { keys: ['person:c', 4, null] }, version: 0 }));
    await useReciterFavourites.persist.rehydrate();
    expect(useReciterFavourites.getState().keys).toEqual(['person:c']);
  });
});

describe('reciter sample', () => {
  it('plays the first ayah of Al-Fatihah, pausing the recitation, and stops when asked again', async () => {
    const pause = jest.spyOn(usePlayer.getState(), 'pause');
    await useReciterSample.getState().toggle(afasy);
    expect(pause).toHaveBeenCalled();
    expect(engine.calls).toEqual(['pause', 'load ayah-7', 'play']);
    expect(useReciterSample.getState().key).toBe(sampleKey(afasy));
    await useReciterSample.getState().toggle(afasy);
    expect(useReciterSample.getState().key).toBeNull();
    expect(engine.calls.at(-1)).toBe('pause');
    pause.mockRestore();
  });

  it('plays only the first ayah of a whole-surah file and falls silent at its end', async () => {
    await useReciterSample.getState().toggle(ajmy);
    expect(engine.calls).toEqual(['pause', 'load chapter-5', 'seek 1000', 'play']);
    engine.emit({ positionMs: 4000 });
    expect(useReciterSample.getState().key).toBe(sampleKey(ajmy));
    engine.emit({ positionMs: 5000 });
    expect(useReciterSample.getState().key).toBeNull();
  });

  it('falls silent when the ayah finishes, when the file fails, and at the cap', async () => {
    await useReciterSample.getState().toggle(afasy);
    engine.emit({ didJustFinish: true });
    expect(useReciterSample.getState().key).toBeNull();

    await useReciterSample.getState().toggle(basit);
    engine.emit({ error: 'no network' });
    expect(useReciterSample.getState().key).toBeNull();

    jest.useFakeTimers();
    try {
      await useReciterSample.getState().toggle(afasy);
      expect(useReciterSample.getState().key).toBe(sampleKey(afasy));
      jest.advanceTimersByTime(SAMPLE_CAP_MS);
      expect(useReciterSample.getState().key).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it('moves to another reciter when one is asked for while the first sounds', async () => {
    await useReciterSample.getState().toggle(afasy);
    await useReciterSample.getState().toggle(basit);
    expect(useReciterSample.getState().key).toBe(sampleKey(basit));
    expect(engine.calls.slice(-3)).toEqual(['pause', 'load ayah-2', 'play']);
  });
});

const variants = [
  // The React Native list says nothing while no sample sounds, and a new pick keeps the recitation's place;
  // the parked SwiftUI list still says "ready" and puts the recitation away.
  { name: 'React Native', Sheet: ReciterSheet, search: 'reciter-search', option: 'radio' as const, idle: null, keepsPlace: true },
  { name: 'SwiftUI', Sheet: ReciterSheetSwift, search: 'reciter-search-swift', option: 'button' as const, idle: 'ready' as const, keepsPlace: false },
];

describe('a long reciter list', () => {
  it('builds the rows that fit the screen first, then the rest', async () => {
    const many = Array.from({ length: 200 }, (_, i) => ({ id: 1000 + i, name: `Reciter ${i}`, style: null, kind: 'chapter' as const, source: 'mp3quran' as const }));
    (useReciters as jest.Mock).mockReturnValue({ data: many, isLoading: false, error: null, refetch: jest.fn() });
    jest.useFakeTimers();
    try {
      await render(wrap(<ReciterSheet />));
      const first = screen.getAllByRole('radio').length;
      expect(first).toBeLessThanOrEqual(20);
      // One frame adds one batch of rows.
      for (let frame = 0; frame < 12; frame++) await act(async () => { jest.advanceTimersByTime(20); });
      expect(screen.getAllByRole('radio').length).toBeGreaterThanOrEqual(200);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('reciter samples (React Native)', () => {
  it('shows a sample loading, then says plainly when it could not be played', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    let fail: (e: Error) => void = () => undefined;
    engine.load = () => new Promise<void>((_, reject) => { fail = reject; });
    await render(wrap(<ReciterSheet />));
    await fireEvent.press(screen.getByRole('button', { name: reciterText.hearSample('Ahmad Al-Ajmy') }));
    await flush();
    expect(screen.getByTestId('reciter-row-loading')).toBeTruthy();
    expect(screen.queryByTestId('reciter-equaliser')).toBeNull();
    await act(async () => fail(new Error('offline')));
    await flush();
    expect(screen.getByText(reciterText.sampleFailed)).toBeTruthy();
    expect(announce).toHaveBeenCalledWith(reciterText.sampleFailed);
    expect(screen.queryByTestId('reciter-row-loading')).toBeNull();
    announce.mockRestore();
  });

  it('says the top sample is loading, then playing', async () => {
    let done: () => void = () => undefined;
    engine.load = () => new Promise<void>((resolve) => { done = resolve; });
    await render(wrap(<ReciterSheet />));
    await fireEvent.press(screen.getByTestId('reciter-hero-sample'));
    await flush();
    expect(screen.getByTestId('reciter-sample-loading')).toBeTruthy();
    expect(screen.getByText(reciterText.loadingSample)).toBeTruthy();
    await act(async () => done());
    await flush();
    expect(screen.getByText(reciterText.playingSample)).toBeTruthy();
  });

  it('keeps a recitation going in the new voice when another reciter is picked', async () => {
    await act(async () => usePlayer.getState().playChapter(1, [{ verseKey: '1:1', url: 'u1', segments: [] }]));
    await render(wrap(<ReciterSheet />));
    await fireEvent.press(screen.getByRole('radio', { name: /^Ahmad Al-Ajmy, / }));
    await flush();
    expect(useReaderSettings.getState()).toMatchObject({ reciterId: 5, reciterSource: 'mp3quran' });
    expect(usePlayer.getState()).toMatchObject({ chapter: 1, verseKey: '1:1' });
  });
});

describe.each(variants)('reciter list as on the board ($name)', ({ Sheet, search, option, idle, keepsPlace }) => {
  const saysIdle = () => {
    if (idle) expect(screen.getByText(reciterText.ready)).toBeTruthy();
    else expect(screen.queryByTestId('reciter-sample-status')).toBeNull();
  };
  const isSelected = (el: { props: Record<string, unknown> }) => {
    const state = el.props.accessibilityState as { selected?: boolean } | undefined;
    const traits = (el.props.modifiers as { $type: string; params: unknown[] }[] | undefined)?.some(
      (m) => m.$type === 'accessibilityAddTraits' && (m.params[0] as string[]).includes('isSelected'),
    );
    return state?.selected === true || traits === true;
  };

  it('heads the list with Reciters, a way to close, and the reciter reading now', async () => {
    await render(wrap(<Sheet />));
    expect(screen.getByText(reciterText.title)).toBeTruthy();
    expect(screen.getByText(reciterText.tapToSwitch)).toBeTruthy();
    const hero = within(screen.getByTestId('reciter-current'));
    expect(hero.getByText(reciterText.readingForYou)).toBeTruthy();
    saysIdle();
    expect(hero.getByText('Mishari Alafasy')).toBeTruthy();
    expect(hero.getByText(heroDetail(afasy))).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.readerClose }));
    expect(router.back).toHaveBeenCalled();
  });

  it('marks the reciter reading now in the list and offers the others by name', async () => {
    await render(wrap(<Sheet />));
    expect(screen.getByText(reciterText.readingNow)).toBeTruthy();
    expect(isSelected(screen.getByRole(option, { name: /^Mishari Alafasy, / }))).toBe(true);
    const other = screen.getByRole(option, { name: /^Ahmad Al-Ajmy, Murattal · / });
    expect(isSelected(other)).toBe(false);
    await fireEvent.press(other);
    expect(useReaderSettings.getState()).toMatchObject({ reciterId: 5, reciterKind: 'chapter', reciterSource: 'mp3quran' });
    expect(within(screen.getByTestId('reciter-current')).getByText('Ahmad Al-Ajmy')).toBeTruthy();
  });

  it('plays a sample from a row and from the top, and says so', async () => {
    await render(wrap(<Sheet />));
    await fireEvent.press(screen.getByRole('button', { name: reciterText.hearSample('Ahmad Al-Ajmy') }));
    await flush();
    expect(engine.calls).toContain('load chapter-5');
    const stop = screen.getByRole('button', { name: reciterText.stopSampleOf('Ahmad Al-Ajmy') });
    expect(isSelected(stop)).toBe(true);
    saysIdle();
    await fireEvent.press(stop);
    expect(screen.getAllByRole('button', { name: reciterText.hearSample('Ahmad Al-Ajmy') }).length).toBeGreaterThan(0);

    await fireEvent.press(screen.getByTestId('reciter-hero-sample'));
    await flush();
    expect(engine.calls).toContain('load ayah-7');
    expect(screen.getByText(reciterText.playingSample)).toBeTruthy();
    expect(screen.getByTestId('reciter-hero-sample').props.accessibilityLabel).toBe(reciterText.stopSample);
    expect(screen.getByRole('button', { name: reciterText.stopSampleOf('Mishari Alafasy') })).toBeTruthy();
    await act(async () => { engine.emit({ didJustFinish: true }); });
    saysIdle();
  });

  it('silences the sample and lets go of its player when the list closes', async () => {
    await render(wrap(<Sheet />));
    await fireEvent.press(screen.getByTestId('reciter-hero-sample'));
    await flush();
    await screen.unmount();
    expect(useReciterSample.getState().key).toBeNull();
    expect(engine.calls.slice(-2)).toEqual(['pause', 'release']);
  });

  it('keeps a reciter with the heart and lists them under Favourites', async () => {
    await render(wrap(<Sheet />));
    await fireEvent.press(screen.getByTestId('reciter-filter-favourites'));
    expect(screen.getByText(reciterText.noFavourites)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('reciter-filter-all'));

    await fireEvent.press(screen.getByRole('button', { name: reciterText.addFavourite('Ahmad Al-Ajmy') }));
    const heart = screen.getByRole('button', { name: reciterText.removeFavourite('Ahmad Al-Ajmy') });
    expect(isSelected(heart)).toBe(true);
    expect(useReciterFavourites.getState().keys).toHaveLength(1);

    await fireEvent.press(screen.getByTestId('reciter-filter-favourites'));
    expect(isSelected(screen.getByTestId('reciter-filter-favourites'))).toBe(true);
    expect(screen.getByRole(option, { name: /^Ahmad Al-Ajmy, / })).toBeTruthy();
    expect(screen.queryByRole(option, { name: /^Mahmoud Khalil Al-Husary, / })).toBeNull();

    await fireEvent.changeText(screen.getByTestId(search), 'zzz');
    expect(screen.getByText(reciterText.noMatch)).toBeTruthy();
  });

  it('filters to the reciters for learning', async () => {
    await render(wrap(<Sheet />));
    for (const label of [reciterText.filterAll, reciterText.filterFavourites, reciterText.filterMujawwad, reciterText.filterLearning]) {
      expect(screen.getByRole('button', { name: label })).toBeTruthy();
    }
    await fireEvent.press(screen.getByRole('button', { name: reciterText.filterLearning }));
    expect(screen.getByRole(option, { name: /^Mahmoud Khalil Al-Husary, / })).toBeTruthy();
    expect(screen.queryByRole(option, { name: /^Ahmad Al-Ajmy, / })).toBeNull();
  });

  it('switches between the styles of the reciter reading now', async () => {
    const grouped = groupPeople(reciters, '').some((p) => p.recordings.includes(basit) && p.recordings.includes(basitMujawwad));
    expect(grouped).toBe(true);
    useReaderSettings.setState({ reciterId: 2, reciterKind: 'ayah', reciterSource: 'qf' });
    await act(async () => usePlayer.getState().playChapter(1, [{ verseKey: '1:1', url: 'u1', segments: [] }]));
    await render(wrap(<Sheet />));
    const hero = within(screen.getByTestId('reciter-current'));
    expect(isSelected(hero.getByRole(option, { name: /^AbdulBaset AbdulSamad, Murattal, / }))).toBe(true);
    await fireEvent.press(hero.getByRole(option, { name: /^AbdulBaset AbdulSamad, Mujawwad, / }));
    expect(useReaderSettings.getState()).toMatchObject({ reciterId: 51, reciterKind: 'chapter', reciterSource: 'mp3quran' });
    expect(usePlayer.getState().verseKey).toBe(keepsPlace ? '1:1' : null);
    expect(isSelected(hero.getByRole(option, { name: /^AbdulBaset AbdulSamad, Mujawwad, / }))).toBe(true);
    expect(hero.getByText(heroDetail(basitMujawwad))).toBeTruthy();
  });
});
