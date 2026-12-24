import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ChapterScreen from '../../../../app/adhkar/[id]';
import type { Verse } from '../../../api/types';
import type { AudioEngine, EngineStatus } from '../../../audio/engine';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { useInterfaceLanguage } from '../../../i18n/store';
import { progressKey, useAdhkar } from '../../../state/adhkar';
import { usePrayerSettings } from '../../prayer/settings';
import { AdhkarCard } from '../AdhkarCard';
import { refreshAdhkarAudio } from '../audioSource';
import { setDhikrEngine, useDhikrAudio } from '../dhikrAudio';
import { BOOK_TEXT, bookTextLine } from '../bookFace';
import { chapterById, stepsFor, visibleItems } from '../logic';
import { MAX_STRING } from '../ornament';
import type { AdhkarSlot, HisnItem } from '../types';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// React Native's StatusBar keeps a setImmediate handle between renders. One made under fake timers and
// cleared under real ones stalls Node's own queue, and every test after it waits for ever.
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));

let mockParams: Record<string, unknown> = {};
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true), replace: jest.fn(), navigate: jest.fn(), dismissTo: jest.fn(), setParams: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));

// The set of keep-awake tags held right now: a tag is held while a component that asked for it is mounted.
const mockAwake = new Set<string>();
jest.mock('expo-keep-awake', () => ({
  useKeepAwake: (tag: string) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { useEffect } = require('react');
    useEffect(() => {
      mockAwake.add(tag);
      return () => void mockAwake.delete(tag);
    }, [tag]);
  },
}));

jest.mock('../../../haptics', () => ({
  haptics: { select: jest.fn(), tick: jest.fn(), success: jest.fn(), refresh: jest.fn(), complete: jest.fn(), reveal: jest.fn(), warn: jest.fn() },
}));

let mockReduceMotion = false;
jest.mock('../../../ui/a11y', () => ({
  ...jest.requireActual('../../../ui/a11y'),
  useA11y: () => ({ reduceMotion: mockReduceMotion, reduceTransparency: false }),
}));

// Placeholder words stand for what QF returns; the Quran is never typed into a test.
const mockVerse = (c: number, n: number) =>
  ({
    verseKey: `${c}:${n}`,
    verseNumber: n,
    words: [1, 2, 3].map((p) => ({ position: p, location: `${c}:${n}:${p}`, charType: 'word', textUthmani: `w${p}`, transliteration: { text: `t${p}` } })),
    translations: [{ resourceId: 20, resourceName: 'Saheeh International', text: `Meaning of ${c}:${n}` }],
  }) as unknown as Verse;
let mockRange: (c: number, from: number, to: number) => { data?: Verse[]; isError?: boolean; refetch?: () => void } = (c, from, to) => ({
  data: Array.from({ length: to - from + 1 }, (_, i) => mockVerse(c, from + i)),
});
const mockMarkAdhkar = jest.fn();
let mockLearnerId: string | null = 'kid';
jest.mock('../../../api/queries', () => ({
  useActiveLearnerId: () => mockLearnerId,
  useMarkAdhkar: () => ({ mutate: mockMarkAdhkar }),
  useVerseRange: (c: number, from: number, to: number) => mockRange(c, from, to),
  useChapters: () => ({ data: [{ id: 32, nameSimple: 'As-Sajdah' }, { id: 67, nameSimple: 'Al-Mulk' }] }),
}));
jest.mock('../../teacher/MushafAyah', () => {
  const { Text } = jest.requireActual('react-native');
  return { MushafAyah: ({ verse }: { verse: Verse }) => <Text testID={`mushaf-ayah-${verse.verseKey}`}>{verse.words.map((w) => w.textUthmani).join(' ')}</Text> };
});

// Records which arrow an icon draws and whether it would still flip with the native layout direction.
jest.mock('../../../ui/icons', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    ...jest.requireActual('../../../ui/icons'),
    Icon: ({ name, mirror = true }: { name: string; mirror?: boolean }) => <Text testID="icon" accessibilityHint={`${name}${mirror ? ' mirrored' : ''}`} />,
  };
});
const arrowIn = (el: Parameters<typeof within>[0]) => within(el).getByTestId('icon').props.accessibilityHint as string;

const at = (h: number, m = 0) => new Date(2026, 11, 15, h, m);
// The prayer feature gives each time as the city's clock reading in a Date's UTC fields, with the
// city's time zone beside it. These fixtures have that shape, for the zone the tests run in.
const HERE = { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };
const wallClock = <T extends Record<string, Date>>(times: T): T =>
  Object.fromEntries(
    Object.entries(times).map(([k, d]) => [k, new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()))]),
  ) as T;
const TIMES = wallClock({ Fajr: at(5, 30), Dhuhr: at(12, 15), Asr: at(15, 0), Maghrib: at(17, 40), Isha: at(19, 10) });
let mockPrayer: () => unknown = () => ({ times: TIMES, location: HERE, now: at(8) });
jest.mock('../../prayer/usePrayerData', () => ({ usePrayerData: () => mockPrayer() }));
let mockDeviceLocationActive = true;
jest.mock('../../prayer/location', () => ({ usePrayerLocation: () => ({ deviceLocationActive: mockDeviceLocationActive }) }));

const mockCopy = jest.fn(async (_text: string) => true);
const mockShare = jest.fn(async (_uri: string, _o: unknown) => undefined);
const mockCapture = jest.fn(async (_ref: unknown, _o: unknown) => 'file:///dhikr.png');
jest.mock('expo-clipboard', () => ({ setStringAsync: (text: string) => mockCopy(text) }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: async () => true, shareAsync: (uri: string, o: unknown) => mockShare(uri, o) }));
jest.mock('react-native-view-shot', () => ({ captureRef: (ref: unknown, o: unknown) => mockCapture(ref, o) }));
jest.mock('../audioSource', () => ({ ...jest.requireActual('../audioSource'), refreshAdhkarAudio: jest.fn(async () => undefined) }));
jest.mock('../audioFiles', () => ({ savedDhikrAudio: () => null, saveDhikrAudio: async (_id: number, url: string) => url }));

type FakeEngine = AudioEngine & { calls: string[]; emit: (s: Partial<EngineStatus>) => void };
const fakeEngine = (): FakeEngine => {
  let listener: ((s: EngineStatus) => void) | null = null;
  const calls: string[] = [];
  return {
    calls,
    emit: (s) => listener?.({ positionMs: 0, playing: true, didJustFinish: false, error: null, ...s }),
    load: async (url) => void calls.push(`load ${url}`),
    play: () => void calls.push('play'),
    pause: () => void calls.push('pause'),
    seekTo: async () => undefined,
    setRate: () => undefined,
    onStatus: (cb) => {
      listener = cb;
      return () => {
        listener = null;
      };
    },
    release: () => void calls.push('release'),
    showOnLockScreen: () => undefined,
    hideFromLockScreen: () => undefined,
  };
};

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
async function open(params: Record<string, unknown>) {
  mockParams = params;
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ChapterScreen />
    </SafeAreaProvider>,
  );
}

const TODAY = '2026-12-15';
const full = (item: HisnItem, slot: AdhkarSlot | null) => stepsFor(item, slot).reduce((a, b) => a + b, 0);
/** Today's progress with the first `n` items of a chapter done. */
function doneUpTo(chapterId: number, slot: AdhkarSlot | null, n: number) {
  const items = visibleItems(chapterById(chapterId)!, slot);
  const taps = Object.fromEntries(items.slice(0, n).map((i) => [i.id, full(i, slot)]));
  useAdhkar.setState({ progress: { [progressKey(TODAY, chapterId, slot)]: taps } });
}
const counter = () => screen.getByTestId('adhkar-counter');
const tap = async (times = 1) => {
  for (let i = 0; i < times; i++) await fireEvent.press(counter());
};

const ch27 = chapterById(27)!;
const morning = visibleItems(ch27, 'morning');
const evening = visibleItems(ch27, 'evening');

beforeEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
  mockReduceMotion = false;
  mockPrayer = () => ({ times: TIMES, location: HERE, now: at(8) });
  mockDeviceLocationActive = true;
  mockLearnerId = 'kid';
  mockRange = (c, from, to) => ({ data: Array.from({ length: to - from + 1 }, (_, i) => mockVerse(c, from + i)) });
  usePrayerSettings.setState({ useDeviceLocation: true });
  useAdhkar.setState({ favourites: [], progress: {}, lastOpened: null, showTranslit: true, showMeaning: null, textSize: 'medium', audio: null, audioCheckedAt: 0 });
  useInterfaceLanguage.setState({ account: 'en', byLearner: {} });
});

describe('opening a chapter', () => {
  it('opens at the first dhikr not yet done, with "n of N" in the header', async () => {
    doneUpTo(27, 'morning', 1);
    await open({ id: '27', slot: 'morning' });
    expect(screen.getByText(copy.adhkar.ofN(2, morning.length))).toBeTruthy();
    expect(counter().props.accessibilityLabel).toBe(copy.adhkar.counterLabel(3)); // 27:2 is said three times
  });

  it('records the chapter as last opened', async () => {
    await open({ id: '37' });
    expect(useAdhkar.getState().lastOpened).toBe(37);
  });

  it('shows the morning subset for slot morning, the evening subset for evening, every item with none', async () => {
    const first = await open({ id: '27', slot: 'morning' });
    expect(screen.getByText(copy.adhkar.ofN(1, morning.length))).toBeTruthy();
    await first.unmount();
    const second = await open({ id: '27', slot: 'evening' });
    expect(screen.getByText(copy.adhkar.ofN(1, evening.length))).toBeTruthy();
    await second.unmount();
    await open({ id: '27', slot: 'all' });
    expect(screen.getByText(copy.adhkar.ofN(1, ch27.items.length))).toBeTruthy();
  });

  it('shows the whole chapter for a slot that is not the chapter\'s, and keys progress without it', async () => {
    const ch = chapterById(9)!;
    await open({ id: '9', slot: 'fajr' });
    expect(screen.getByText(copy.adhkar.ofN(1, ch.items.length))).toBeTruthy();
    await tap();
    expect(useAdhkar.getState().progress[progressKey(TODAY, 9, null)]).toEqual({ [ch.items[0]!.id]: 1 });
  });

  it.each([{ id: '9999' }, { id: 'abc' }, { id: '27.5' }, {}, { id: ['27', '28'] }])('shows a calm not-found page for %p', async (params) => {
    await open(params);
    expect(screen.getByText(copy.adhkar.notFound)).toBeTruthy();
    expect(screen.queryByTestId('adhkar-counter')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.toBook }));
    expect(router.replace).toHaveBeenCalledWith('/adhkar');
    await fireEvent.press(screen.getByTestId('adhkar-back'));
    expect(router.back).toHaveBeenCalled();
  });
});

describe('the header', () => {
  it('star toggles the chapter as a favourite', async () => {
    await open({ id: '37' });
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.favouriteAdd }));
    expect(useAdhkar.getState().favourites).toEqual([37]);
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.favouriteRemove }));
    expect(useAdhkar.getState().favourites).toEqual([]);
  });

  it('shows the chapter title', async () => {
    await open({ id: '37' });
    expect(screen.getByText('Invocations against the oppression of rulers')).toBeTruthy();
  });
});

describe('the counter', () => {
  it('three taps on a count-3 dhikr mark it done, then it pages on after 400 ms', async () => {
    jest.useFakeTimers();
    doneUpTo(27, 'morning', 1);
    await open({ id: '27', slot: 'morning' });
    const item = morning[1]!;
    await tap(2);
    expect(within(counter()).getByText(copy.adhkar.tally(2, 3), { includeHiddenElements: true })).toBeTruthy();
    expect(haptics.select).toHaveBeenCalledTimes(2);
    expect(haptics.success).not.toHaveBeenCalled();
    await tap();
    expect(useAdhkar.getState().progress[progressKey(TODAY, 27, 'morning')]![item.id]).toBe(3);
    expect(haptics.success).toHaveBeenCalledTimes(1);
    expect(counter().props.accessibilityLabel).toBe(copy.adhkar.counterDone);
    expect(screen.getByText(copy.adhkar.ofN(2, morning.length))).toBeTruthy(); // not yet
    await act(() => jest.advanceTimersByTime(400));
    expect(screen.getByText(copy.adhkar.ofN(3, morning.length))).toBeTruthy();
  });

  it('a count of one still waits for its tap', async () => {
    await open({ id: '37' });
    expect(counter().props.accessibilityLabel).toBe(copy.adhkar.counterLabel(1));
    expect(within(counter()).getByText(copy.adhkar.tapWhenSaid, { includeHiddenElements: true })).toBeTruthy();
  });

  it('ignores taps once done, and pages on once only', async () => {
    jest.useFakeTimers();
    doneUpTo(27, 'morning', 1);
    await open({ id: '27', slot: 'morning' });
    await tap(5);
    expect(useAdhkar.getState().progress[progressKey(TODAY, 27, 'morning')]![morning[1]!.id]).toBe(3);
    expect(haptics.success).toHaveBeenCalledTimes(1);
    await act(() => jest.advanceTimersByTime(2000));
    expect(screen.getByText(copy.adhkar.ofN(3, morning.length))).toBeTruthy();
  });

  it('pages on at once when reduce motion is on', async () => {
    jest.useFakeTimers();
    mockReduceMotion = true;
    doneUpTo(27, 'morning', 1);
    await open({ id: '27', slot: 'morning' });
    await tap(3);
    expect(screen.getByText(copy.adhkar.ofN(3, morning.length))).toBeTruthy();
  });

  it('a page turned by hand cancels the pending turn', async () => {
    jest.useFakeTimers();
    doneUpTo(27, 'morning', 1);
    await open({ id: '27', slot: 'morning' });
    await tap(3);
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.previous }));
    expect(screen.getByText(copy.adhkar.ofN(1, morning.length))).toBeTruthy();
    await act(() => jest.advanceTimersByTime(1000));
    expect(screen.getByText(copy.adhkar.ofN(1, morning.length))).toBeTruthy();
  });

  it('leaves no timer running after the screen closes', async () => {
    jest.useFakeTimers();
    const set = jest.spyOn(global, 'setTimeout');
    const clear = jest.spyOn(global, 'clearTimeout');
    doneUpTo(27, 'morning', 1);
    const view = await open({ id: '27', slot: 'morning' });
    await tap(3);
    const turns = set.mock.calls.flatMap((call, i) => (call[1] === 400 ? [set.mock.results[i]!.value] : []));
    expect(turns).toHaveLength(1);
    await view.unmount();
    expect(clear).toHaveBeenCalledWith(turns[0]);
    set.mockRestore();
    clear.mockRestore();
  });

  it('ticks when a step completes and shows the step', async () => {
    await open({ id: '25' }); // 25:1 is asked three times, then once
    expect(within(counter()).getByText(copy.adhkar.step(1, 2))).toBeTruthy();
    await tap(3);
    expect(haptics.tick).toHaveBeenCalledTimes(1);
    expect(within(counter()).getByText(copy.adhkar.step(2, 2))).toBeTruthy();
    expect(counter().props.accessibilityLabel).toBe(`${copy.adhkar.step(2, 2)}, ${copy.adhkar.counterLabel(1)}`);
  });

  it('next and previous turn the pages, and stop at the ends', async () => {
    await open({ id: '37' });
    expect(screen.getByRole('button', { name: copy.adhkar.previous }).props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.next }));
    expect(screen.getByText(copy.adhkar.ofN(2, 2))).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.adhkar.next }).props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('reset clears the chapter and goes back to its first page', async () => {
    doneUpTo(27, 'morning', 3);
    await open({ id: '27', slot: 'morning' });
    expect(screen.getByText(copy.adhkar.ofN(4, morning.length))).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.reset }));
    expect(useAdhkar.getState().progress[progressKey(TODAY, 27, 'morning')]).toBeUndefined();
    expect(screen.getByText(copy.adhkar.ofN(1, morning.length))).toBeTruthy();
  });
});

describe('progress counts for the same day as the Today card', () => {
  it('before Fajr the taps go to the day before, and the card sees them', async () => {
    mockPrayer = () => ({ times: TIMES, location: HERE, now: at(4) });
    const view = await open({ id: '28' }); // 28:1 is said three times
    await tap(3);
    expect(useAdhkar.getState().progress[progressKey('2026-12-14', 28, null)]).toEqual({ [chapterById(28)!.items[0]!.id]: 3 });
    await view.unmount();
    await render(<AdhkarCard />);
    expect(screen.getByTestId('adhkar-card').props.accessibilityLabel).toContain(`${copy.adhkar.sleep} · ${copy.adhkar.progress(1, chapterById(28)!.items.length)}`);
    expect(screen.getByText(copy.adhkar.progress(1, chapterById(28)!.items.length))).toBeTruthy();
  });

  it('uses the calendar day when the prayer times are not the Learner\'s own', async () => {
    mockPrayer = () => ({ times: TIMES, location: HERE, now: at(4) });
    mockDeviceLocationActive = false;
    // A zone with no city, so there are not even approximate times (whatever zone the tests run in).
    const real = Intl.DateTimeFormat.prototype.resolvedOptions;
    const zone = jest.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockImplementation(function (this: Intl.DateTimeFormat) {
      return { ...real.call(this), timeZone: 'Pacific/Fiji' };
    });
    try {
      await open({ id: '28' });
      await tap();
      expect(Object.keys(useAdhkar.getState().progress)).toEqual([progressKey(TODAY, 28, null)]);
    } finally {
      zone.mockRestore();
    }
  });

  it('still counts when the prayer data cannot be had', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockPrayer = () => {
      throw new Error('no prayer data');
    };
    await open({ id: '37' });
    await tap();
    expect(Object.keys(useAdhkar.getState().progress)[0]).toMatch(/^\d{4}-\d{2}-\d{2}:37$/);
  });

  it('keeps the session\'s key when the clock passes Fajr while open', async () => {
    let now = at(5, 0);
    mockPrayer = () => ({ times: TIMES, location: HERE, now });
    const view = await open({ id: '28' });
    now = at(6, 0);
    await view.rerender(
      <SafeAreaProvider initialMetrics={metrics}>
        <ChapterScreen />
      </SafeAreaProvider>,
    );
    await tap();
    expect(Object.keys(useAdhkar.getState().progress)).toEqual([progressKey('2026-12-14', 28, null)]);
  });
});

describe('the page', () => {
  it('sets the dhikr in the book’s face, tall enough that iOS keeps its tops', async () => {
    await open({ id: '37' });
    const ar = chapterById(37)!.items[0]!.parts[0] as { ar: string };
    const style = StyleSheet.flatten(screen.getByText(ar.ar).props.style);
    expect(style.fontFamily).toBe(BOOK_TEXT);
    expect(style.fontSize).toBe(26);
    expect(style.lineHeight).toBeGreaterThanOrEqual(bookTextLine(26));
  });

  it('the transliteration toggle hides and shows it, and the choice is kept', async () => {
    await open({ id: '37' });
    const part = chapterById(37)!.items[0]!.parts[0] as { translit: string };
    expect(screen.getByText(part.translit)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.translitHide }));
    expect(useAdhkar.getState().showTranslit).toBe(false);
    expect(screen.queryByText(part.translit)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.translitShow }));
    expect(useAdhkar.getState().showTranslit).toBe(true);
    expect(screen.getByText(part.translit)).toBeTruthy();
  });

  it('ar interface leaves the transliteration off while the Learner has never chosen, and the toggle brings it back', async () => {
    useInterfaceLanguage.setState({ account: 'ar', byLearner: {} });
    useAdhkar.setState({ showTranslit: null });
    await open({ id: '37' });
    const part = chapterById(37)!.items[0]!.parts[0] as { translit: string };
    expect(screen.queryByText(part.translit)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.translitShow }));
    expect(useAdhkar.getState().showTranslit).toBe(true);
    expect(screen.getByText(part.translit)).toBeTruthy();
  });

  it('ar interface keeps the transliteration the Learner chose to show', async () => {
    useInterfaceLanguage.setState({ account: 'ar', byLearner: {} });
    useAdhkar.setState({ showTranslit: true });
    await open({ id: '37' });
    const part = chapterById(37)!.items[0]!.parts[0] as { translit: string };
    expect(screen.getByText(part.translit)).toBeTruthy();
  });

  it('en interface shows the transliteration while the Learner has never chosen', async () => {
    useAdhkar.setState({ showTranslit: null });
    await open({ id: '37' });
    const part = chapterById(37)!.items[0]!.parts[0] as { translit: string };
    expect(screen.getByText(part.translit)).toBeTruthy();
  });

  it('ar interface hides English meaning', async () => {
    useInterfaceLanguage.setState({ account: 'ar', byLearner: {} });
    await open({ id: '37' });
    const part = chapterById(37)!.items[0]!.parts[0] as { ar: string; en: string };
    expect(screen.getByText(part.ar)).toBeTruthy();
    expect(screen.queryByText(part.en)).toBeNull();
  });

  describe('the Aa text-size control', () => {
    const control = () => screen.getByTestId('adhkar-text-size');
    const arabicSize = () => StyleSheet.flatten(screen.getAllByTestId('dhikr-arabic')[0]!.props.style).fontSize;

    it('is a 44-point button named for what it does and valued by the current size', async () => {
      await open({ id: '37' });
      expect(control().props.accessibilityRole).toBe('button');
      expect(control().props.accessibilityLabel).toBe(copy.adhkar.textSize);
      expect(control().props.accessibilityValue).toEqual({ text: copy.adhkar.textSizeName('medium') });
      const style = StyleSheet.flatten(control().props.style);
      expect(style.width).toBeGreaterThanOrEqual(44);
      expect(style.height).toBeGreaterThanOrEqual(44);
    });

    it('cycles medium → large → small → medium, the Arabic at 32, 22 then 26, and keeps the choice', async () => {
      await open({ id: '37' });
      expect(arabicSize()).toBe(26);
      await fireEvent.press(control());
      expect(useAdhkar.getState().textSize).toBe('large');
      expect(arabicSize()).toBe(32);
      expect(control().props.accessibilityValue).toEqual({ text: copy.adhkar.textSizeName('large') });
      await fireEvent.press(control());
      expect(useAdhkar.getState().textSize).toBe('small');
      expect(arabicSize()).toBe(22);
      await fireEvent.press(control());
      expect(useAdhkar.getState().textSize).toBe('medium');
      expect(arabicSize()).toBe(26);
    });

    it('opens at the size kept on the device, in every interface language', async () => {
      useAdhkar.setState({ textSize: 'large' });
      for (const account of ['en', 'ar', 'ha'] as const) {
        useInterfaceLanguage.setState({ account, byLearner: {} });
        const { unmount } = await open({ id: '37' });
        expect(arabicSize()).toBe(32);
        await unmount();
      }
    });
  });

  it('ar interface has a meaning toggle, off at first, that shows the meaning and keeps the choice', async () => {
    useInterfaceLanguage.setState({ account: 'ar', byLearner: {} });
    await open({ id: '37' });
    const part = chapterById(37)!.items[0]!.parts[0] as { en: string };
    expect(useAdhkar.getState().showMeaning).toBeNull();
    expect(screen.queryByText(part.en)).toBeNull();
    const show = screen.getByRole('button', { name: copy.adhkar.meaningShow });
    expect(show).toBeTruthy();
    await fireEvent.press(show);
    expect(useAdhkar.getState().showMeaning).toBe(true);
    expect(screen.getByText(part.en)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.meaningHide }));
    expect(useAdhkar.getState().showMeaning).toBe(false);
    expect(screen.queryByText(part.en)).toBeNull();
  });

  it('ar interface shows the meaning from the start once the Learner chose to', async () => {
    useInterfaceLanguage.setState({ account: 'ar', byLearner: {} });
    useAdhkar.setState({ showMeaning: true });
    await open({ id: '37' });
    const part = chapterById(37)!.items[0]!.parts[0] as { en: string };
    expect(screen.getByText(part.en)).toBeTruthy();
  });

  it('has no meaning toggle in English or Hausa, which always show the meaning, whatever was stored', async () => {
    useAdhkar.setState({ showMeaning: false });
    for (const account of ['en', 'ha'] as const) {
      useInterfaceLanguage.setState({ account, byLearner: {} });
      const { unmount } = await open({ id: '37' });
      const part = chapterById(37)!.items[0]!.parts[0] as { en: string };
      expect(screen.queryByTestId('adhkar-meaning-toggle')).toBeNull();
      expect(screen.getByText(part.en)).toBeTruthy();
      await unmount();
    }
  });

  it('ha interface shows English meaning', async () => {
    useInterfaceLanguage.setState({ account: 'ha', byLearner: {} });
    await open({ id: '37' });
    const part = chapterById(37)!.items[0]!.parts[0] as { en: string };
    expect(screen.getByText(part.en)).toBeTruthy();
  });

  it('ar interface hides the Quran meaning too, keeping the Mushaf', async () => {
    useInterfaceLanguage.setState({ account: 'ar', byLearner: {} });
    doneUpTo(25, null, 5);
    await open({ id: '25' }); // 25:6 is Ayat al-Kursi
    expect(screen.getByTestId('mushaf-ayah-2:255')).toBeTruthy();
    expect(screen.queryByText('Meaning of 2:255')).toBeNull();
  });

  it('never draws an empty meaning or transliteration line, and keeps the parts in book order', async () => {
    doneUpTo(25, null, 4);
    await open({ id: '25' }); // 25:5: a note, then al-Ikhlas, al-Falaq, an-Nas (each after its basmala), then the book's closing line
    const item = chapterById(25)!.items[4]!;
    const notes = item.parts.filter((p) => p.kind === 'text' && p.en.trim() !== '');
    expect(screen.getAllByTestId('dhikr-meaning')).toHaveLength(notes.length);
    expect(screen.queryAllByTestId('dhikr-translit')).toHaveLength(0);
    const order = screen.getAllByTestId(/^(dhikr-text-part|quran-part)$/).map((e) => e.props.testID);
    const drawn = item.parts.filter((p) => p.kind !== 'basmala');
    expect(order).toEqual(drawn.map((p) => (p.kind === 'text' ? 'dhikr-text-part' : 'quran-part')));
    // The note has no Arabic of its own, so only the closing line is drawn in the du'a face.
    expect(screen.getAllByTestId('dhikr-arabic')).toHaveLength(item.parts.filter((p) => p.kind === 'text' && p.ar.trim() !== '').length);
    // Each surah's basmala is drawn as Mushaf inside that surah's own frame, never as du'a text.
    const panels = screen.getAllByTestId('quran-part');
    ['112:1', '113:1', '114:1'].forEach((key, i) => {
      expect(within(panels[i]!).getByTestId(`mushaf-ayah-${key}`)).toBeTruthy();
      expect(within(panels[i]!).getAllByTestId('quran-basmala')).toHaveLength(1);
    });
    expect(screen.getAllByTestId('quran-basmala')).toHaveLength(3);
  });

  it('a Quran panel that fails shows its error and retry, while the du\'a text around it stays', async () => {
    const refetch = jest.fn();
    mockRange = () => ({ isError: true, refetch });
    doneUpTo(25, null, 5);
    await open({ id: '25' });
    const note = chapterById(25)!.items[5]!.parts[1] as { ar: string; en: string };
    expect(screen.getByText(copy.adhkar.quranError)).toBeTruthy();
    expect(screen.queryByTestId('mushaf-ayah-2:255')).toBeNull();
    expect(screen.getByText(note.ar)).toBeTruthy();
    expect(screen.getByText(note.en)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.retry }));
    expect(refetch).toHaveBeenCalled();
  });

  it('a read part links to the surah in the reader', async () => {
    const ch28 = chapterById(28)!;
    const index = ch28.items.findIndex((i) => i.parts.some((p) => p.kind === 'read'));
    doneUpTo(28, null, index);
    await open({ id: '28' });
    await fireEvent.press(screen.getByRole('link', { name: copy.adhkar.read('As-Sajdah') }));
    expect(router.push).toHaveBeenCalledWith('/reader/32');
    expect(screen.getByRole('link', { name: copy.adhkar.read('Al-Mulk') })).toBeTruthy();
  });
});

describe('a cold open before the device has read its saved adhkar', () => {
  afterEach(() => jest.restoreAllMocks());

  it('waits quietly, writes nothing, then opens where the Learner was and records the chapter', async () => {
    jest.useFakeTimers({ now: at(8), doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval', 'queueMicrotask'] });
    const items = visibleItems(chapterById(25)!, null);
    const taps = Object.fromEntries(items.slice(0, 2).map((i) => [i.id, full(i, null)]));
    const saved = JSON.stringify({ state: { favourites: [4], lastOpened: 9, progress: { [progressKey(TODAY, 25, null)]: taps } }, version: 2 });
    let release: () => void = () => {};
    const read = new Promise<string>((resolve) => {
      release = () => resolve(saved);
    });
    jest.spyOn(AsyncStorage, 'getItem').mockImplementation((key: string) => (key === 'jariya.adhkar' ? read : Promise.resolve(null)));
    const setItem = jest.spyOn(AsyncStorage, 'setItem');
    setItem.mockClear(); // the storage mock's own jest.fn keeps earlier tests' writes
    const hydrating = useAdhkar.persist.rehydrate();

    await open({ id: '25' });
    expect(screen.queryByTestId('adhkar-counter')).toBeNull();
    expect(screen.queryByText(copy.adhkar.ofN(1, items.length))).toBeNull();
    expect(screen.getByTestId('adhkar-back')).toBeTruthy();
    expect(useAdhkar.getState().lastOpened).toBeNull();
    expect(setItem).not.toHaveBeenCalledWith('jariya.adhkar', expect.anything());

    await act(async () => {
      release();
      await hydrating;
    });
    expect(screen.getByText(copy.adhkar.ofN(3, items.length))).toBeTruthy();
    expect(useAdhkar.getState().lastOpened).toBe(25);
    expect(useAdhkar.getState().favourites).toEqual([4]);
  });
});

describe('the arrows follow the interface language, not the native layout direction', () => {
  const arrows = () => ({
    back: arrowIn(screen.getByTestId('adhkar-back')),
    previous: arrowIn(screen.getByRole('button', { name: copy.adhkar.previous })),
    next: arrowIn(screen.getByRole('button', { name: copy.adhkar.next })),
  });

  it('point back to the left and on to the right in English', async () => {
    await open({ id: '27', slot: 'all' });
    expect(arrows()).toEqual({ back: 'back', previous: 'back', next: 'chevron' });
  });

  it('point back to the right and on to the left in Arabic, even before a restart flips the native layout', async () => {
    useInterfaceLanguage.setState({ account: 'ar', byLearner: {} });
    await open({ id: '27', slot: 'all' });
    expect(arrows()).toEqual({ back: 'chevron', previous: 'chevron', next: 'back' });
  });

  it('the page that is not found points back the way the language reads', async () => {
    useInterfaceLanguage.setState({ account: 'ar', byLearner: {} });
    await open({ id: '9999' });
    expect(arrowIn(screen.getByTestId('adhkar-back'))).toBe('chevron');
  });
});

describe('the portal: the small door back to the chapters', () => {
  it('goes to the book, with the tick of a button, and is a button of its own beside the star', async () => {
    await open({ id: '27', slot: 'morning' });
    const portal = screen.getByRole('button', { name: copy.adhkar.openChapters });
    expect(portal.props.testID).toBe('adhkar-portal');
    await fireEvent.press(portal);
    expect(router.dismissTo).toHaveBeenCalledTimes(1);
    expect(router.dismissTo).toHaveBeenCalledWith('/adhkar');
    expect(router.push).not.toHaveBeenCalled();
    expect(haptics.select).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: copy.adhkar.favouriteAdd })).toBeTruthy();
  });

  it('is at least 44 points each way, and does not touch the count', async () => {
    await open({ id: '27', slot: 'morning' });
    const portal = screen.getByTestId('adhkar-portal');
    const box = StyleSheet.flatten(portal.props.style);
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    await fireEvent.press(portal);
    expect(useAdhkar.getState().progress).toEqual({});
  });

  it('is named in Arabic in the Arabic interface', async () => {
    useInterfaceLanguage.setState({ account: 'ar', byLearner: {} });
    await open({ id: '27', slot: 'all' });
    expect(screen.getByRole('button', { name: 'كل الأبواب' })).toBeTruthy();
  });
});

describe('the beads under the header', () => {
  // Decoration, hidden from screen readers: the queries must ask for hidden elements.
  const hidden = { includeHiddenElements: true };
  const beads = () => ({
    on: screen.queryAllByTestId('adhkar-page-bead-on', hidden).length,
    off: screen.queryAllByTestId('adhkar-page-bead', hidden).length,
    now: screen.queryAllByTestId('adhkar-page-bead-now', hidden).length,
  });

  it('one bead a dhikr: gold for those done, a star for the page being read', async () => {
    doneUpTo(27, 'morning', 3);
    await open({ id: '27', slot: 'morning' });
    expect(morning.length).toBeLessThanOrEqual(MAX_STRING);
    expect(beads()).toEqual({ on: 3, off: morning.length - 4, now: 1 });
  });

  it('the star moves with the page, and a dhikr finished turns its bead gold', async () => {
    jest.useFakeTimers();
    await open({ id: '37' }); // two adhkar, once each
    expect(beads()).toEqual({ on: 0, off: 1, now: 1 });
    await tap();
    await act(() => jest.advanceTimersByTime(400));
    expect(screen.getByText(copy.adhkar.ofN(2, 2))).toBeTruthy();
    expect(beads()).toEqual({ on: 1, off: 0, now: 1 });
  });

  it('are hidden from screen readers, and a long chapter never has more than one line of them', async () => {
    await open({ id: '27', slot: 'all' });
    const row = screen.getByTestId('adhkar-page-beads', hidden);
    expect(row.props.accessibilityElementsHidden).toBe(true);
    expect(row.props.importantForAccessibility).toBe('no-hide-descendants');
    const all = beads();
    expect(all.on + all.off + all.now).toBe(Math.min(visibleItems(ch27, null).length, MAX_STRING));
    expect(all.now).toBe(1);
  });

  it('a chapter of one dhikr has no string at all', async () => {
    const one = [...Array(200).keys()].map((id) => chapterById(id)).find((c) => c && c.items.length === 1)!;
    await open({ id: String(one.id) });
    expect(screen.queryByTestId('adhkar-page-beads', hidden)).toBeNull();
  });
});

describe('turning a page', () => {
  const turn = () => {
    const style = StyleSheet.flatten(screen.getByTestId('adhkar-page-turn').props.style);
    return { opacity: style.opacity as number, x: (style.transform as { translateX: number }[])[0]!.translateX };
  };

  it('the first page is simply there', async () => {
    await open({ id: '27', slot: 'all' });
    expect(turn()).toEqual({ opacity: 1, x: 0 });
  });

  it('the next page comes in from the far side, the previous from the near side', async () => {
    await open({ id: '27', slot: 'all' });
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.next }));
    expect(turn().x).toBeGreaterThan(0);
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.previous }));
    expect(turn().x).toBeLessThan(0);
  });

  it('mirrors in Arabic, where the next page lies to the left', async () => {
    useInterfaceLanguage.setState({ account: 'ar', byLearner: {} });
    await open({ id: '27', slot: 'all' });
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.next }));
    expect(turn().x).toBeLessThan(0);
  });

  it('does not move at all with Reduce Motion', async () => {
    mockReduceMotion = true;
    await open({ id: '27', slot: 'all' });
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.next }));
    expect(screen.getByText(copy.adhkar.ofN(2, visibleItems(ch27, null).length))).toBeTruthy();
    expect(turn()).toEqual({ opacity: 1, x: 0 });
  });
});

describe('the glow of a dhikr just finished', () => {
  const glow = () => StyleSheet.flatten(screen.getByTestId('adhkar-counter-glow', { includeHiddenElements: true }).props.style);

  it('is not lit on a page that opens already done, and never takes a tap', async () => {
    doneUpTo(37, null, 2);
    await open({ id: '37' });
    expect(glow().opacity).toBe(0);
    expect(screen.getByTestId('adhkar-counter-glow', { includeHiddenElements: true }).props.pointerEvents).toBe('none');
  });

  it('stays dark with Reduce Motion, though the dhikr is still marked done', async () => {
    jest.useFakeTimers();
    mockReduceMotion = true;
    // The chapter's last dhikr, with the first still to do: there is no page to turn to, so the counter stays to be read.
    const items = visibleItems(chapterById(37)!, null);
    await open({ id: '37' });
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.next }));
    await tap(full(items[items.length - 1]!, null));
    expect(counter().props.accessibilityLabel).toBe(copy.adhkar.counterDone);
    expect(glow().opacity).toBe(0);
  });
});

describe('the recordings', () => {
  const BASE = 'https://audio.example.org/hisn';
  let engine: FakeEngine;
  beforeEach(() => {
    engine = fakeEngine();
    setDhikrEngine(engine);
    useDhikrAudio.getState().stop();
    useDhikrAudio.setState({ failed: null });
  });
  afterEach(() => setDhikrEngine(null));
  const withAudio = (ids: number[]) => useAdhkar.setState({ audio: { baseUrl: BASE, ids } });
  const flush = () => act(async () => undefined);

  it('asks where the recordings are, and shows no play button while none are known', async () => {
    await open({ id: '27', slot: 'morning' });
    expect(refreshAdhkarAudio).toHaveBeenCalled();
    expect(screen.queryByTestId('adhkar-listen')).toBeNull();
    expect(screen.queryByTestId('adhkar-play-all')).toBeNull();
  });

  it('shows no Listen for a dhikr without a recording', async () => {
    withAudio([morning[1]!.id, morning[2]!.id]);
    await open({ id: '27', slot: 'morning' });
    expect(screen.queryByTestId('adhkar-listen')).toBeNull();
    expect(screen.getByTestId('adhkar-play-all')).toBeTruthy();
  });

  it('Listen plays the dhikr on the page, and Pause stops it', async () => {
    withAudio(morning.map((i) => i.id));
    await open({ id: '27', slot: 'morning' });
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.listen }));
    await flush();
    expect(engine.calls).toEqual(expect.arrayContaining([`load ${BASE}/${morning[0]!.id}.mp3`, 'play']));
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.audioPause }));
    expect(useDhikrAudio.getState().current).toBeNull();
    expect(screen.getByRole('button', { name: copy.adhkar.listen })).toBeTruthy();
  });

  describe('the audio dock above the counter', () => {
    const dock = () => screen.getByTestId('adhkar-audio-dock');

    it('sits outside the scroll, between the page and the counter, with 44-point buttons', async () => {
      withAudio(morning.map((i) => i.id));
      await open({ id: '27', slot: 'morning' });
      const scroll = screen.getByTestId(`dhikr-page-${morning[0]!.id}`);
      expect(within(scroll).queryByTestId('adhkar-listen')).toBeNull();
      expect(within(scroll).queryByTestId('adhkar-play-all')).toBeNull();
      const siblings = dock().parent!.children.map((c) => (typeof c === 'string' ? '' : (c as { props: { testID?: string } }).props.testID ?? ''));
      expect(siblings.indexOf(`dhikr-page-${morning[0]!.id}`)).toBeLessThan(siblings.indexOf('adhkar-audio-dock'));
      for (const id of ['adhkar-listen', 'adhkar-play-all']) {
        expect(StyleSheet.flatten(screen.getByTestId(id).props.style).minHeight).toBeGreaterThanOrEqual(44);
      }
    });

    it('is in the interface’s reading order: Listen at the start edge, Play all after it', async () => {
      withAudio(morning.map((i) => i.id));
      await open({ id: '27', slot: 'morning' });
      const ids = dock().children.map((c) => (c as { props: { testID?: string } }).props.testID);
      expect(ids).toEqual(['adhkar-listen', 'adhkar-play-all']);
      expect(StyleSheet.flatten(dock().props.style).flexDirection).toBe('row'); // reversed by the screen's own direction in Arabic
    });

    it('is not drawn when nothing on the page can be played', async () => {
      await open({ id: '27', slot: 'morning' });
      expect(screen.queryByTestId('adhkar-audio-dock')).toBeNull();
    });

    it('shows a spinner and "Loading…" from the press until the voice is heard, then Pause', async () => {
      withAudio(morning.map((i) => i.id));
      await open({ id: '27', slot: 'morning' });
      await act(async () => useDhikrAudio.setState({ current: morning[0]!.id, sounding: false, failed: null }));
      expect(screen.getByTestId('adhkar-audio-loading')).toBeTruthy();
      expect(screen.getByRole('button', { name: `${copy.adhkar.loading}…` })).toBeTruthy();
      await act(async () => useDhikrAudio.setState({ sounding: true }));
      expect(screen.queryByTestId('adhkar-audio-loading')).toBeNull();
      expect(screen.getByRole('button', { name: copy.adhkar.audioPause })).toBeTruthy();
    });

    it('says "Couldn’t play. Try again" when the recording fails, and the button tries again', async () => {
      withAudio(morning.map((i) => i.id));
      await open({ id: '27', slot: 'morning' });
      await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.listen }));
      await flush();
      await act(async () => engine.emit({ error: 'boom' }));
      expect(useDhikrAudio.getState().failed).toBe(morning[0]!.id);
      const retry = screen.getByRole('button', { name: copy.adhkar.audioRetry });
      expect(screen.queryByTestId('adhkar-audio-loading')).toBeNull();
      engine.calls.length = 0;
      await fireEvent.press(retry);
      await flush();
      expect(engine.calls).toContain(`load ${BASE}/${morning[0]!.id}.mp3`);
      expect(useDhikrAudio.getState().failed).toBeNull();
      expect(screen.queryByRole('button', { name: copy.adhkar.audioRetry })).toBeNull();
    });

    it('shows the failure only on the dhikr that failed', async () => {
      withAudio(morning.map((i) => i.id));
      await open({ id: '27', slot: 'morning' });
      await act(async () => useDhikrAudio.setState({ failed: morning[0]!.id }));
      expect(screen.getByRole('button', { name: copy.adhkar.audioRetry })).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.next }));
      expect(screen.queryByRole('button', { name: copy.adhkar.audioRetry })).toBeNull();
      expect(screen.getByRole('button', { name: copy.adhkar.listen })).toBeTruthy();
    });
  });

  it('a page turned by hand stops the recording', async () => {
    withAudio(morning.map((i) => i.id));
    await open({ id: '27', slot: 'morning' });
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.listen }));
    await flush();
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.next }));
    expect(useDhikrAudio.getState().current).toBeNull();
  });

  it('Play all reads from the page shown, and the page follows the voice', async () => {
    mockReduceMotion = true;
    withAudio(morning.map((i) => i.id));
    doneUpTo(27, 'morning', 1);
    await open({ id: '27', slot: 'morning' });
    expect(screen.getByText(copy.adhkar.ofN(2, morning.length))).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.playAll }));
    await flush();
    expect(engine.calls).toContain(`load ${BASE}/${morning[1]!.id}.mp3`);
    await act(async () => engine.emit({ didJustFinish: true, playing: false }));
    await flush();
    expect(engine.calls).toContain(`load ${BASE}/${morning[2]!.id}.mp3`);
    expect(screen.getByText(copy.adhkar.ofN(3, morning.length))).toBeTruthy();
    expect(useDhikrAudio.getState().all).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.playAllStop }));
    expect(useDhikrAudio.getState()).toMatchObject({ current: null, all: false });
  });

  it('keeps the screen awake while Play all reads, and lets it go when it stops or the screen closes', async () => {
    mockAwake.clear();
    mockReduceMotion = true;
    withAudio(morning.map((i) => i.id));
    const view = await open({ id: '27', slot: 'morning' });
    expect(mockAwake.size).toBe(0);
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.playAll }));
    await flush();
    expect(mockAwake.has('jariya-adhkar-play-all')).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.playAllStop }));
    expect(mockAwake.size).toBe(0);
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.playAll }));
    await flush();
    expect(mockAwake.size).toBe(1);
    await view.unmount();
    expect(mockAwake.size).toBe(0);
  });

  it('counting done while the dhikr sounds lets it finish, then turns the page', async () => {
    jest.useFakeTimers();
    withAudio(morning.map((i) => i.id));
    doneUpTo(27, 'morning', 1);
    await open({ id: '27', slot: 'morning' });
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.listen }));
    await flush();
    await tap(3);
    await act(() => jest.advanceTimersByTime(2000));
    expect(screen.getByText(copy.adhkar.ofN(2, morning.length))).toBeTruthy();
    expect(useDhikrAudio.getState().current).toBe(morning[1]!.id);
    await act(async () => engine.emit({ didJustFinish: true, playing: false }));
    expect(screen.getByText(copy.adhkar.ofN(3, morning.length))).toBeTruthy();
  });

  it('counting done while the chapter is read through leaves the turning to the voice', async () => {
    jest.useFakeTimers();
    withAudio(morning.map((i) => i.id));
    doneUpTo(27, 'morning', 1);
    await open({ id: '27', slot: 'morning' });
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.playAll }));
    await flush();
    await tap(3);
    await act(() => jest.advanceTimersByTime(2000));
    expect(screen.getByText(copy.adhkar.ofN(2, morning.length))).toBeTruthy();
    expect(useDhikrAudio.getState()).toMatchObject({ current: morning[1]!.id, all: true });
  });

  it('a page turned by hand while waiting for the voice drops the pending turn', async () => {
    jest.useFakeTimers();
    withAudio(morning.map((i) => i.id));
    doneUpTo(27, 'morning', 1);
    await open({ id: '27', slot: 'morning' });
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.listen }));
    await flush();
    await tap(3);
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.previous }));
    await act(async () => engine.emit({ didJustFinish: true, playing: false }));
    await act(() => jest.advanceTimersByTime(2000));
    expect(screen.getByText(copy.adhkar.ofN(1, morning.length))).toBeTruthy();
  });

  it('lets go of the player when the chapter closes', async () => {
    withAudio(morning.map((i) => i.id));
    const view = await open({ id: '27', slot: 'morning' });
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.listen }));
    await flush();
    await view.unmount();
    expect(engine.calls).toContain('release');
    expect(useDhikrAudio.getState().current).toBeNull();
  });
});

describe('a tap just after a page turned by itself', () => {
  const taps = (item: HisnItem) => useAdhkar.getState().progress[progressKey(TODAY, 27, 'morning')]?.[item.id] ?? 0;

  it('is ignored for 600 ms, then counts', async () => {
    jest.useFakeTimers();
    doneUpTo(27, 'morning', 1);
    await open({ id: '27', slot: 'morning' });
    await tap(3);
    await act(() => jest.advanceTimersByTime(400));
    expect(screen.getByText(copy.adhkar.ofN(3, morning.length))).toBeTruthy();
    await tap();
    expect(taps(morning[2]!)).toBe(0);
    await act(() => jest.advanceTimersByTime(500));
    await tap();
    expect(taps(morning[2]!)).toBe(0);
    await act(() => jest.advanceTimersByTime(100));
    await tap();
    expect(taps(morning[2]!)).toBe(1);
  });

  it('is ignored with Reduce Motion too, where the page turns at once', async () => {
    jest.useFakeTimers();
    mockReduceMotion = true;
    doneUpTo(27, 'morning', 1);
    await open({ id: '27', slot: 'morning' });
    await tap(3);
    await tap();
    expect(taps(morning[2]!)).toBe(0);
    await act(() => jest.advanceTimersByTime(600));
    await tap();
    expect(taps(morning[2]!)).toBe(1);
  });

  it('is not ignored after a page turned by hand', async () => {
    jest.useFakeTimers();
    doneUpTo(27, 'morning', 1);
    await open({ id: '27', slot: 'morning' });
    await tap(3);
    await act(() => jest.advanceTimersByTime(400));
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.next }));
    await tap();
    expect(taps(morning[3]!)).toBe(1);
  });
});

describe('taking one count back', () => {
  const taps = (item: HisnItem) => useAdhkar.getState().progress[progressKey(TODAY, 27, 'morning')]?.[item.id] ?? 0;
  const longPress = () => fireEvent(counter(), 'longPress');

  it('a long press takes one back, ticks, and says the count that is left', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    doneUpTo(27, 'morning', 1);
    await open({ id: '27', slot: 'morning' });
    await tap(2);
    jest.clearAllMocks();
    await longPress();
    expect(taps(morning[1]!)).toBe(1);
    expect(haptics.select).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith(copy.adhkar.counterLabel(2));
    expect(counter().props.accessibilityLabel).toBe(copy.adhkar.counterLabel(2));
    announce.mockRestore();
  });

  it('does nothing on a dhikr with no count', async () => {
    await open({ id: '37' });
    jest.clearAllMocks();
    await longPress();
    expect(useAdhkar.getState().progress).toEqual({});
    expect(haptics.select).not.toHaveBeenCalled();
  });

  it('takes one back from a dhikr already done, which is then no longer done, and holds back the page turn', async () => {
    jest.useFakeTimers();
    doneUpTo(27, 'morning', 1);
    await open({ id: '27', slot: 'morning' });
    await tap(3);
    expect(counter().props.accessibilityLabel).toBe(copy.adhkar.counterDone);
    await longPress();
    expect(taps(morning[1]!)).toBe(2);
    expect(counter().props.accessibilityLabel).toBe(copy.adhkar.counterLabel(1));
    await act(() => jest.advanceTimersByTime(2000));
    expect(screen.getByText(copy.adhkar.ofN(2, morning.length))).toBeTruthy();
  });

  it('a tap on a done counter still does nothing, though the counter takes the long press', async () => {
    doneUpTo(27, 'morning', 2);
    await open({ id: '27', slot: 'morning' });
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.previous }));
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.previous }));
    expect(counter().props.accessibilityLabel).toBe(copy.adhkar.counterDone);
    await tap(2);
    expect(taps(morning[0]!)).toBe(full(morning[0]!, 'morning'));
    expect(counter().props.accessibilityState).toMatchObject({ disabled: true });
    await longPress();
    expect(taps(morning[0]!)).toBe(full(morning[0]!, 'morning') - 1);
  });

  it('is offered to a screen reader as an action named "decrement"', async () => {
    doneUpTo(27, 'morning', 1);
    await open({ id: '27', slot: 'morning' });
    await tap(2);
    expect(counter().props.accessibilityActions).toEqual([{ name: 'decrement', label: copy.adhkar.takeOneBack }]);
    expect(counter().props.accessibilityHint).toBe(copy.adhkar.takeOneBackHint);
    await fireEvent(counter(), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    expect(taps(morning[1]!)).toBe(1);
    await fireEvent(counter(), 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
    expect(taps(morning[1]!)).toBe(1);
  });
});

describe('start again, and its undo', () => {
  const key = progressKey(TODAY, 27, 'morning');
  const bar = () => screen.queryByTestId('adhkar-undo-bar');

  it('clears at once, then offers to put the counts back', async () => {
    jest.useFakeTimers();
    doneUpTo(27, 'morning', 3);
    await open({ id: '27', slot: 'morning' });
    const counts = { ...useAdhkar.getState().progress[key] };
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.reset }));
    expect(useAdhkar.getState().progress[key]).toBeUndefined();
    expect(within(bar()!).getByText(copy.adhkar.startedAgain)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.undo }));
    expect(useAdhkar.getState().progress[key]).toEqual(counts);
    expect(screen.getByText(copy.adhkar.ofN(4, morning.length))).toBeTruthy();
    expect(bar()).toBeNull();
  });

  it('goes by itself after five seconds, leaving the chapter cleared', async () => {
    jest.useFakeTimers();
    doneUpTo(27, 'morning', 3);
    await open({ id: '27', slot: 'morning' });
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.reset }));
    await act(() => jest.advanceTimersByTime(4900));
    expect(bar()).not.toBeNull();
    await act(() => jest.advanceTimersByTime(200));
    expect(bar()).toBeNull();
    expect(useAdhkar.getState().progress[key]).toBeUndefined();
  });

  it('goes at the next tap', async () => {
    doneUpTo(27, 'morning', 3);
    await open({ id: '27', slot: 'morning' });
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.reset }));
    await tap();
    expect(bar()).toBeNull();
  });

  it('is not offered when there was nothing to take back', async () => {
    await open({ id: '27', slot: 'morning' });
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.reset }));
    expect(bar()).toBeNull();
  });

  it('is announced, with an undo button at least 44 points tall, and is still without Reduce Motion', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    mockReduceMotion = true;
    doneUpTo(27, 'morning', 2);
    await open({ id: '27', slot: 'morning' });
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.reset }));
    expect(announce).toHaveBeenCalledWith(copy.adhkar.startedAgain);
    expect(StyleSheet.flatten(bar()!.props.style).opacity).toBe(1);
    expect(StyleSheet.flatten(screen.getByTestId('adhkar-undo').props.style).minHeight).toBeGreaterThanOrEqual(44);
    announce.mockRestore();
  });

  it('leaves no timer running when the screen closes', async () => {
    jest.useFakeTimers();
    const set = jest.spyOn(global, 'setTimeout');
    const clear = jest.spyOn(global, 'clearTimeout');
    doneUpTo(27, 'morning', 2);
    const view = await open({ id: '27', slot: 'morning' });
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.reset }));
    const timers = set.mock.calls.flatMap((call, i) => (call[1] === 5000 ? [set.mock.results[i]!.value] : []));
    expect(timers).toHaveLength(1);
    await view.unmount();
    expect(clear).toHaveBeenCalledWith(timers[0]);
    set.mockRestore();
    clear.mockRestore();
  });
});

describe('the compact counter of a dhikr said once', () => {
  const HIDDEN = { includeHiddenElements: true };
  const petals = () => ({
    gilt: within(counter()).queryAllByTestId('rosette-gilt', HIDDEN).length > 0,
    plain: within(counter()).queryAllByTestId('rosette-plain', HIDDEN).length > 0,
  });

  it('is one bar, tall enough to press, that reads "Tap when said" and then "Done"', async () => {
    await open({ id: '37' });
    expect(StyleSheet.flatten(counter().props.style).minHeight).toBeGreaterThanOrEqual(66);
    expect(within(counter()).getByText(copy.adhkar.tapWhenSaid, HIDDEN)).toBeTruthy();
    expect(petals()).toEqual({ gilt: false, plain: true });
    expect(within(counter()).queryByText(copy.adhkar.tally(0, 1), HIDDEN)).toBeNull();
    await tap();
    expect(within(counter()).getByText(copy.adhkar.counterDone, HIDDEN)).toBeTruthy();
    expect(petals()).toEqual({ gilt: false, plain: false }); // a tick takes the medallion's place
    expect(counter().props.accessibilityLabel).toBe(copy.adhkar.counterDone);
    expect(haptics.success).toHaveBeenCalledTimes(1);
  });

  it('takes the long press like the medallion does', async () => {
    await open({ id: '37' });
    await tap();
    await fireEvent(counter(), 'longPress');
    expect(within(counter()).getByText(copy.adhkar.tapWhenSaid, HIDDEN)).toBeTruthy();
  });

  it('leaves a count of three on the medallion', async () => {
    doneUpTo(27, 'morning', 1);
    await open({ id: '27', slot: 'morning' });
    expect(within(counter()).queryByText(copy.adhkar.tapWhenSaid, HIDDEN)).toBeNull();
    expect(petals()).toEqual({ gilt: false, plain: true });
    expect(within(counter()).getByText(copy.adhkar.tally(0, 3), HIDDEN)).toBeTruthy();
  });
});

describe('a long count is told in thirty-threes', () => {
  it('ticks harder at 33 and 66 of a hundred, and says the tally', async () => {
    jest.useFakeTimers();
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    await open({ id: '84' }); // one dhikr, said a hundred times
    await tap(32);
    expect(haptics.tick).not.toHaveBeenCalled();
    await tap();
    expect(haptics.tick).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenLastCalledWith(copy.adhkar.tally(33, 100));
    await tap(32);
    expect(haptics.tick).toHaveBeenCalledTimes(1);
    await tap();
    expect(haptics.tick).toHaveBeenCalledTimes(2);
    await tap(33);
    expect(haptics.tick).toHaveBeenCalledTimes(3); // 99
    await tap();
    expect(haptics.success).toHaveBeenCalledTimes(1); // 100: the finishing haptic (not a tick); the chapter's closing leaf comes later
    expect(haptics.tick).toHaveBeenCalledTimes(3);
    announce.mockRestore();
  });
});

describe('chapter 27 opened with no slot: morning, evening or all', () => {
  const choice = (name: string) => screen.getByRole('radio', { name });
  const selected = (name: string) => choice(name).props.accessibilityState.selected;

  it('starts at the half the clock says, from the prayer times, with the whole chapter a tap away', async () => {
    await open({ id: '27' }); // 08:00, between Fajr and Asr
    expect(selected(copy.adhkar.slotMorning)).toBe(true);
    expect(selected(copy.adhkar.slotEvening)).toBe(false);
    expect(screen.getByText(copy.adhkar.ofN(1, morning.length))).toBeTruthy();
    await tap();
    expect(useAdhkar.getState().progress[progressKey(TODAY, 27, 'morning')]).toEqual({ [morning[0]!.id]: 1 });
  });

  it('starts at evening from Asr', async () => {
    mockPrayer = () => ({ times: TIMES, location: HERE, now: at(16) });
    await open({ id: '27' });
    expect(selected(copy.adhkar.slotEvening)).toBe(true);
    expect(screen.getByText(copy.adhkar.ofN(1, evening.length))).toBeTruthy();
  });

  it('starts at evening in the small hours, before Fajr', async () => {
    mockPrayer = () => ({ times: TIMES, location: HERE, now: at(2) });
    await open({ id: '27' });
    expect(selected(copy.adhkar.slotEvening)).toBe(true);
  });

  it('goes by the clock when there are no prayer times', async () => {
    mockPrayer = () => {
      throw new Error('no prayer data');
    };
    await open({ id: '27' });
    expect(screen.getByTestId('adhkar-slot-chooser')).toBeTruthy();
    expect(selected(new Date().getHours() >= 15 || new Date().getHours() < 4 ? copy.adhkar.slotEvening : copy.adhkar.slotMorning)).toBe(true);
  });

  it('puts the choice in the address, and each half shows its own adhkar and its own count', async () => {
    const view = await open({ id: '27' });
    await fireEvent.press(choice(copy.adhkar.slotEvening));
    expect(router.setParams).toHaveBeenLastCalledWith({ slot: 'evening' });
    mockParams = { id: '27', slot: 'evening' };
    await view.rerender(
      <SafeAreaProvider initialMetrics={metrics}>
        <ChapterScreen />
      </SafeAreaProvider>,
    );
    expect(selected(copy.adhkar.slotEvening)).toBe(true);
    expect(screen.getByText(copy.adhkar.ofN(1, evening.length))).toBeTruthy();
    await tap();
    expect(useAdhkar.getState().progress[progressKey(TODAY, 27, 'evening')]).toBeDefined();

    await fireEvent.press(choice(copy.adhkar.slotAll));
    expect(router.setParams).toHaveBeenLastCalledWith({ slot: 'all' });
    mockParams = { id: '27', slot: 'all' };
    await view.rerender(
      <SafeAreaProvider initialMetrics={metrics}>
        <ChapterScreen />
      </SafeAreaProvider>,
    );
    expect(selected(copy.adhkar.slotAll)).toBe(true);
    expect(screen.getByText(copy.adhkar.ofN(1, ch27.items.length))).toBeTruthy();
    expect(morning.length).toBeLessThan(ch27.items.length);
    expect(evening.length).toBeLessThan(ch27.items.length);
  });

  it('labels an item that belongs to one half only when the whole chapter is read, and not inside a half', async () => {
    const onlyOne = ch27.items.findIndex((i) => i.slots?.length === 1);
    expect(onlyOne).toBeGreaterThan(-1);
    const view = await open({ id: '27', slot: 'all' });
    for (let i = 0; i < onlyOne; i++) await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.next }));
    const label = ch27.items[onlyOne]!.slots![0] === 'morning' ? copy.adhkar.onlyMorning : copy.adhkar.onlyEvening;
    expect(screen.getByTestId('dhikr-only-slot')).toHaveTextContent(label);
    await view.unmount();
    await open({ id: '27', slot: 'morning' });
    expect(screen.queryByTestId('dhikr-only-slot')).toBeNull();
  });

  it('does not ask again for the half already shown', async () => {
    await open({ id: '27', slot: 'morning' });
    await fireEvent.press(choice(copy.adhkar.slotMorning));
    expect(router.setParams).not.toHaveBeenCalled();
  });

  it('has segments of at least 44 points, and no control at all on other chapters', async () => {
    const view = await open({ id: '27', slot: 'all' });
    expect(StyleSheet.flatten(choice(copy.adhkar.slotAll).props.style).minHeight).toBeGreaterThanOrEqual(44);
    await view.unmount();
    await open({ id: '37' });
    expect(screen.queryByTestId('adhkar-slot-chooser')).toBeNull();
  });
});

describe('sharing a dhikr', () => {
  const first = visibleItems(chapterById(37)!, null)[0]!;
  const sheet = async () => {
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.share }));
    await act(async () => undefined);
  };
  beforeEach(() => {
    jest.useFakeTimers();
    mockCopy.mockClear();
    mockShare.mockClear();
    mockCapture.mockClear();
  });

  it('opens a small sheet from the Share button', async () => {
    await open({ id: '37' });
    expect(screen.queryByTestId('adhkar-share-sheet')).toBeNull();
    await sheet();
    expect(screen.getByTestId('adhkar-share-sheet')).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.adhkar.shareCopyText })).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.adhkar.shareAsImage })).toBeTruthy();
  });

  it('copies the dhikr on the page: its text, its reference, then Jariya', async () => {
    await open({ id: '37' });
    await sheet();
    await fireEvent.press(screen.getByTestId('adhkar-share-copy'));
    await act(async () => undefined);
    expect(mockCopy).toHaveBeenCalledTimes(1);
    const out = mockCopy.mock.calls[0]![0];
    const part = first.parts[0] as { ar: string; en: string; translit: string };
    expect(out.startsWith(part.ar.trim())).toBe(true);
    expect(out).toContain(part.translit.trim());
    expect(out).toContain(part.en.trim());
    if (first.source?.en) expect(out).toContain(first.source.en);
    expect(out.endsWith(copy.adhkar.shareSignature)).toBe(true);
    expect(haptics.success).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: copy.adhkar.shareCopied })).toBeTruthy();
  });

  it('copies the Arabic reference in the Arabic interface, and leaves out the hidden meaning', async () => {
    useInterfaceLanguage.setState({ account: 'ar', byLearner: {} });
    await open({ id: '37' });
    await sheet();
    await fireEvent.press(screen.getByTestId('adhkar-share-copy'));
    await act(async () => undefined);
    const out = mockCopy.mock.calls[0]![0];
    const part = first.parts[0] as { en: string };
    expect(out).not.toContain(part.en.trim());
    if (first.source?.ar) expect(out).toContain(first.source.ar);
  });

  it('copies a passage of the Quran as its reference, never its Arabic', async () => {
    doneUpTo(25, null, 5);
    await open({ id: '25' }); // 25:6 is Ayat al-Kursi
    await sheet();
    await fireEvent.press(screen.getByTestId('adhkar-share-copy'));
    await act(async () => undefined);
    const out = mockCopy.mock.calls[0]![0];
    expect(out).toContain(copy.adhkar.quranLabel('2:255'));
    expect(out).not.toContain('w1');
  });

  it('photographs the leaf with the book and app name at its foot, shares the picture, then takes the footer off', async () => {
    await open({ id: '37' });
    await sheet();
    expect(screen.queryByTestId('dhikr-share-footer')).toBeNull();
    let during = false;
    mockCapture.mockImplementationOnce(async () => {
      during = screen.queryByTestId('dhikr-share-footer') !== null;
      return 'file:///dhikr.png';
    });
    await fireEvent.press(screen.getByTestId('adhkar-share-image'));
    await act(async () => jest.advanceTimersByTime(100));
    expect(during).toBe(true);
    expect(mockCapture).toHaveBeenCalledWith(expect.objectContaining({ current: expect.anything() }), expect.objectContaining({ format: 'png' }));
    expect(mockShare).toHaveBeenCalledWith('file:///dhikr.png', expect.objectContaining({ mimeType: 'image/png' }));
    expect(screen.queryByTestId('dhikr-share-footer')).toBeNull();
    expect(screen.queryByTestId('adhkar-share-sheet')).toBeNull();
  });

  it('says so, in the sheet, when the picture could not be taken', async () => {
    await open({ id: '37' });
    await sheet();
    mockCapture.mockRejectedValueOnce(new Error('no'));
    await fireEvent.press(screen.getByTestId('adhkar-share-image'));
    await act(async () => jest.advanceTimersByTime(100));
    expect(screen.getByTestId('adhkar-share-failed')).toHaveTextContent(copy.adhkar.shareImageFailed);
  });
});

describe('the closing leaf after the last dhikr', () => {
  // Chapter 37's last dhikr is not said once; the count is read from the book.
  const LAST = full(visibleItems(chapterById(37)!, null)[1]!, null);
  const closing = () => screen.queryByTestId('adhkar-closing');

  it('shows after the last remaining dhikr is done, 400 ms later, with the chapter named and "N of N"', async () => {
    jest.useFakeTimers();
    doneUpTo(37, null, 1);
    await open({ id: '37' });
    expect(screen.getByText(copy.adhkar.ofN(2, 2))).toBeTruthy();
    await tap(LAST);
    expect(closing()).toBeNull();
    await act(() => jest.advanceTimersByTime(400));
    expect(closing()).toBeTruthy();
    expect(screen.queryByTestId('adhkar-counter')).toBeNull();
    expect(screen.getByTestId('adhkar-closing-title').props.children).toBe('Invocations against the oppression of rulers');
    expect(screen.getByText(copy.adhkar.completeEyebrow)).toBeTruthy();
    expect(screen.getByText(copy.adhkar.closingBlessing)).toBeTruthy();
    expect(screen.getByText(copy.adhkar.ofN(2, 2))).toBeTruthy();
    expect(screen.getByTestId('adhkar-closing-beads', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getAllByTestId('adhkar-bead-on', { includeHiddenElements: true })).toHaveLength(2);
    expect(screen.queryAllByTestId('adhkar-bead', { includeHiddenElements: true })).toHaveLength(0);
  });

  it('shows at once with Reduce Motion, after one success haptic and an announcement', async () => {
    mockReduceMotion = true;
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    doneUpTo(37, null, 1);
    await open({ id: '37' });
    await tap(LAST);
    expect(closing()).toBeTruthy();
    // one for the dhikr just done, one for the arrival
    expect(haptics.success).toHaveBeenCalledTimes(2);
    expect(announce).toHaveBeenLastCalledWith('Invocations against the oppression of rulers');
    announce.mockRestore();
  });

  it.each([
    ['morning', copy.adhkar.closingMorning],
    ['evening', copy.adhkar.closingEvening],
  ] as const)('is named for the %s adhkar of chapter 27', async (slot, words) => {
    const items = visibleItems(ch27, slot);
    doneUpTo(27, slot, items.length);
    await open({ id: '27', slot });
    for (let i = 0; i < items.length; i++) await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.next }));
    expect(screen.getByTestId('adhkar-closing-title').props.children).toBe(words);
    expect(screen.queryByText(copy.adhkar.completeEyebrow)).toBeNull();
  });

  it('is reached by Next from the last page only when everything is done', async () => {
    await open({ id: '37' });
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.next }));
    const next = screen.getByRole('button', { name: copy.adhkar.next });
    expect(next.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(next);
    expect(closing()).toBeNull();
    expect(screen.getByText(copy.adhkar.ofN(2, 2))).toBeTruthy();
  });

  it('is reached by Next from the last page when all is done, and arrival is met only once', async () => {
    doneUpTo(37, null, 2);
    await open({ id: '37' });
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.next }));
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.next }));
    expect(closing()).toBeTruthy();
    expect(haptics.success).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByTestId('adhkar-closing-again'));
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.next }));
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.next }));
    expect(closing()).toBeTruthy();
    expect(haptics.success).toHaveBeenCalledTimes(1);
  });

  it('"Read again" goes back to the first page with the counts as they were', async () => {
    mockReduceMotion = true;
    doneUpTo(37, null, 1);
    await open({ id: '37' });
    await tap(LAST);
    await fireEvent.press(screen.getByTestId('adhkar-closing-again'));
    expect(closing()).toBeNull();
    expect(screen.getByText(copy.adhkar.ofN(1, 2))).toBeTruthy();
    const key = progressKey(TODAY, 37, null);
    const items = visibleItems(chapterById(37)!, null);
    expect(useAdhkar.getState().progress[key]).toEqual(Object.fromEntries(items.map((i) => [i.id, full(i, null)])));
    expect(counter().props.accessibilityLabel).toBe(copy.adhkar.counterDone);
  });

  it('goes to Today, or to the book, from its buttons', async () => {
    doneUpTo(37, null, 2);
    await open({ id: '37' });
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.next }));
    await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.next }));
    await fireEvent.press(screen.getByTestId('adhkar-closing-today'));
    expect(router.dismissTo).toHaveBeenLastCalledWith('/(tabs)/today');
    await fireEvent.press(screen.getByTestId('adhkar-closing-book'));
    expect(router.dismissTo).toHaveBeenLastCalledWith('/adhkar');
  });

  it('draws no bead string for a chapter of one dhikr', async () => {
    jest.useFakeTimers();
    const only = visibleItems(chapterById(2)!, null);
    expect(only).toHaveLength(1);
    await open({ id: '2' });
    await tap(full(only[0]!, null));
    await act(() => jest.advanceTimersByTime(400));
    expect(closing()).toBeTruthy();
    expect(screen.queryByTestId('adhkar-closing-beads', { includeHiddenElements: true })).toBeNull();
  });
});

describe('swiping between adhkar', () => {
  it('wraps the page, and keeps the buttons', async () => {
    await open({ id: '37' });
    expect(screen.getByTestId('adhkar-swipe')).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.adhkar.next })).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.adhkar.previous })).toBeTruthy();
  });
});

describe('the closing leaf marks the day', () => {
  const finish = async (id: number, slot: AdhkarSlot | null) => {
    const items = visibleItems(chapterById(id)!, slot);
    doneUpTo(id, slot, items.length);
    await open({ id: String(id), ...(slot ? { slot } : {}) });
    for (let i = 0; i < items.length; i++) await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.next }));
    expect(screen.getByTestId('adhkar-closing')).toBeTruthy();
  };

  it.each(['morning', 'evening'] as const)('reaching the closing leaf of the %s adhkar ticks that slot once', async (slot) => {
    await finish(27, slot);
    expect(mockMarkAdhkar).toHaveBeenCalledTimes(1);
    expect(mockMarkAdhkar).toHaveBeenCalledWith(slot);
  });

  it('does not tick again when the leaf is left and reached again', async () => {
    await finish(27, 'morning');
    await fireEvent.press(screen.getByTestId('adhkar-closing-again'));
    const items = visibleItems(ch27, 'morning');
    for (let i = 0; i < items.length; i++) await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.next }));
    expect(mockMarkAdhkar).toHaveBeenCalledTimes(1);
  });

  it('never ticks for another chapter', async () => {
    await finish(37, null);
    expect(mockMarkAdhkar).not.toHaveBeenCalled();
  });

  it('ticks both halves once when the whole of chapter 27 is finished', async () => {
    const items = visibleItems(ch27, null);
    doneUpTo(27, null, items.length);
    await open({ id: '27', slot: 'all' });
    for (let i = 0; i < items.length; i++) await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.next }));
    expect(screen.queryByTestId('adhkar-closing')).toBeTruthy();
    expect(mockMarkAdhkar).toHaveBeenCalledTimes(2);
    expect(mockMarkAdhkar).toHaveBeenNthCalledWith(1, 'morning');
    expect(mockMarkAdhkar).toHaveBeenNthCalledWith(2, 'evening');
    await fireEvent.press(screen.getByTestId('adhkar-closing-again'));
    for (let i = 0; i < items.length; i++) await fireEvent.press(screen.getByRole('button', { name: copy.adhkar.next }));
    expect(mockMarkAdhkar).toHaveBeenCalledTimes(2);
  });

  it('does not tick before the closing leaf, nor without a Learner', async () => {
    doneUpTo(27, 'morning', 1);
    await open({ id: '27', slot: 'morning' });
    expect(mockMarkAdhkar).not.toHaveBeenCalled();
    mockLearnerId = null;
    await screen.unmount();
    await finish(27, 'evening');
    expect(mockMarkAdhkar).not.toHaveBeenCalled();
  });
});
