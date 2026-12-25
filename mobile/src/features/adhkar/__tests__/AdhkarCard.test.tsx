import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';
import { haptics } from '../../../haptics';
import { useInterfaceLanguage } from '../../../i18n/store';
import { AdhkarSwift } from '../../../screens/today/cards';
import { localDay, progressKey, useAdhkar } from '../../../state/adhkar';
import { useLearner } from '../../../state/learner';
import { usePrayerSettings } from '../../prayer/settings';
import { AdhkarCard, titleFit } from '../AdhkarCard';
import { chapterById, stepsFor, visibleItems } from '../logic';
import { BOOK_TITLE } from '../bookFace';
import { MAX_FONT_SCALE } from '../../../theme/type';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { reveal: jest.fn(), select: jest.fn(), tick: jest.fn(), success: jest.fn() } }));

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
// usePrayerData falls back to London when there is no location; only a chosen city or a live
// device location makes its times the Learner's own.
let mockDeviceLocationActive = true;
jest.mock('../../prayer/location', () => ({ usePrayerLocation: () => ({ deviceLocationActive: mockDeviceLocationActive }) }));

const morning = visibleItems(chapterById(27)!, 'morning');
const total = (steps: number[]) => steps.reduce((a, b) => a + b, 0);
/** What the card says after the book's title. Its name and its count are drawn as two texts; the label holds the whole line. */
const line = () => (screen.getByTestId('adhkar-card').props.accessibilityLabel as string).replace(/^(Fortress of the Muslim, |حصن المسلم، )/, '');

beforeEach(() => {
  jest.clearAllMocks();
  mockPrayer = () => ({ times: TIMES, location: HERE, now: at(8) });
  useAdhkar.setState({ progress: {}, lastOpened: null });
  useInterfaceLanguage.setState({ account: 'en', byLearner: {} });
  usePrayerSettings.setState({ useDeviceLocation: true });
  mockDeviceLocationActive = true;
});

it('at 08:00 offers the morning adhkar with how many are done', async () => {
  await render(<AdhkarCard />);
  expect(screen.getByText('Fortress of the Muslim')).toBeTruthy();
  expect(screen.getByText('حصن المسلم')).toBeTruthy();
  expect(line()).toBe(`Morning adhkar · 0 of ${morning.length}`);
  expect(screen.queryByTestId('adhkar-card-done')).toBeNull();
});

it('shows the same name and count that it speaks', async () => {
  await render(<AdhkarCard />);
  expect(line()).toBe(`${screen.getByTestId('adhkar-card-name').props.children} · ${screen.getByTestId('adhkar-card-count').props.children}`);
});

it('writes the Arabic title in the book’s title face, tall enough that iOS clips no stroke', async () => {
  await render(<AdhkarCard />);
  const title = screen.getByText('حصن المسلم');
  const style = StyleSheet.flatten(title.props.style);
  expect(style.fontFamily).toBe(BOOK_TITLE);
  expect(style.lineHeight).toBeGreaterThanOrEqual(Math.ceil(style.fontSize * 1.5));
  expect(title.props.numberOfLines).toBeUndefined();
});

it('every line on the card stops growing with the phone text size at the app cap', async () => {
  await render(<AdhkarCard />);
  const lines = within(screen.getByTestId('adhkar-card')).queryAllByText(/.+/);
  expect(lines.length).toBeGreaterThanOrEqual(3);
  for (const text of lines) expect(text.props.maxFontSizeMultiplier).toBe(MAX_FONT_SCALE);
});

it('never cuts the card short: no line on it is limited, so a long one wraps', async () => {
  await render(<AdhkarCard />);
  const card = screen.getByTestId('adhkar-card');
  for (const text of within(card).queryAllByText(/.+/)) expect(text.props.numberOfLines).toBeUndefined();
});

it('the Swift card limits no line either', async () => {
  await render(<AdhkarSwift />);
  const tree = JSON.stringify(screen.toJSON());
  expect(tree).toContain('Morning adhkar'); // the hosted card is in the tree, so the check below means something
  const limited = tree.includes('"lineLimit"');
  expect(limited).toBe(false);
});

it('says plainly when every morning dhikr is done, with a check and nothing more', async () => {
  const key = progressKey(localDay(at(8)), 27, 'morning');
  useAdhkar.setState({ progress: { [key]: Object.fromEntries(morning.map((i) => [i.id, total(stepsFor(i, 'morning'))])) } });
  await render(<AdhkarCard />);
  expect(screen.getByText('Morning adhkar done')).toBeTruthy();
  expect(screen.getByTestId('adhkar-card-done')).toBeTruthy();
  expect(screen.queryByText(/of \d+/)).toBeNull();
  expect(screen.queryByText(/!/)).toBeNull();
});

it('counts a part-done morning from the store', async () => {
  const key = progressKey(localDay(at(8)), 27, 'morning');
  const [first, second] = morning;
  useAdhkar.setState({ progress: { [key]: { [first!.id]: total(stepsFor(first!, 'morning')), [second!.id]: 0 } } });
  await render(<AdhkarCard />);
  expect(line()).toBe(`Morning adhkar · 1 of ${morning.length}`);
});

it('a tap opens chapter 27 in the morning slot', async () => {
  await render(<AdhkarCard />);
  await fireEvent.press(screen.getByTestId('adhkar-card'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/adhkar/[id]', params: { id: '27', slot: 'morning' } });
});

it('a long press opens the whole book, with a buzz', async () => {
  await render(<AdhkarCard />);
  await fireEvent(screen.getByTestId('adhkar-card'), 'longPress');
  expect(router.push).toHaveBeenCalledWith('/adhkar');
  expect(haptics.reveal).toHaveBeenCalledTimes(1);
});

it('a tap does not buzz', async () => {
  await render(<AdhkarCard />);
  await fireEvent.press(screen.getByTestId('adhkar-card'));
  expect(haptics.reveal).not.toHaveBeenCalled();
});

it('before sleep opens chapter 28 without a slot', async () => {
  mockPrayer = () => ({ times: TIMES, location: HERE, now: at(22) });
  await render(<AdhkarCard />);
  expect(line()).toMatch(/^Before sleep · 0 of \d+$/);
  await fireEvent.press(screen.getByTestId('adhkar-card'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/adhkar/[id]', params: { id: '28' } });
});

describe('prayer times as the prayer feature gives them: the city’s clock, kept in UTC fields', () => {
  // Dubai is UTC+4 all year. Fajr 05:40 on the wall is 01:40Z; a clock of 09:21 is 05:21Z.
  const wall = (h: number, m: number) => new Date(Date.UTC(2026, 11, 16, h, m));
  const dubai = { Fajr: wall(5, 40), Dhuhr: wall(12, 18), Asr: wall(15, 14), Maghrib: wall(17, 35), Isha: wall(18, 55) };
  const location = { timeZone: 'Asia/Dubai' };

  it('at 09:21 in Dubai it is morning, not before sleep', async () => {
    mockPrayer = () => ({ times: dubai, location, now: new Date('2026-12-16T05:21:00.000Z') });
    await render(<AdhkarCard />);
    expect(line()).toBe(`Morning adhkar · 0 of ${morning.length}`);
  });

  it('five minutes after Dhuhr in Dubai it offers the after-salah adhkar for Dhuhr', async () => {
    mockPrayer = () => ({ times: dubai, location, now: new Date('2026-12-16T08:23:00.000Z') });
    await render(<AdhkarCard />);
    await fireEvent.press(screen.getByTestId('adhkar-card'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/adhkar/[id]', params: { id: '25', slot: 'dhuhr' } });
  });

  it('at 22:00 in Dubai it is before sleep', async () => {
    mockPrayer = () => ({ times: dubai, location, now: new Date('2026-12-16T18:00:00.000Z') });
    await render(<AdhkarCard />);
    expect(line()).toMatch(/^Before sleep · 0 of \d+$/);
  });
});

it('without prayer times and nothing opened yet, offers the book: 132 chapters', async () => {
  mockPrayer = () => ({ times: null, now: at(8) });
  await render(<AdhkarCard />);
  expect(screen.getByText('132 chapters')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('adhkar-card'));
  expect(router.push).toHaveBeenCalledWith('/adhkar');
});

it('without prayer times, offers the last chapter opened', async () => {
  mockPrayer = () => ({ times: null, now: at(8) });
  useAdhkar.setState({ lastOpened: 1 });
  await render(<AdhkarCard />);
  expect(line()).toMatch(/^Supplications for when you wake up · 0 of \d+$/);
  await fireEvent.press(screen.getByTestId('adhkar-card'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/adhkar/[id]', params: { id: '1' } });
});

it('still shows when the prayer data throws or comes back empty', async () => {
  mockPrayer = () => {
    throw new Error('no location');
  };
  const first = await render(<AdhkarCard />);
  expect(screen.getByText('132 chapters')).toBeTruthy();
  await first.unmount();

  mockPrayer = () => ({ times: { Fajr: undefined, Dhuhr: new Date(Number.NaN) }, now: undefined });
  const second = await render(<AdhkarCard />);
  expect(screen.getByText('132 chapters')).toBeTruthy();
  await second.unmount();

  mockPrayer = () => undefined;
  await render(<AdhkarCard />);
  expect(screen.getByText('132 chapters')).toBeTruthy();
});

it('shows for a guest with no Learner', async () => {
  useLearner.setState({ learnerId: null });
  await render(<AdhkarCard />);
  expect(line()).toBe(`Morning adhkar · 0 of ${morning.length}`);
});

it('ar interface: the Arabic title comes first, once, and the row reads right to left', async () => {
  useInterfaceLanguage.setState({ account: 'ar' });
  await render(<AdhkarCard />);
  const button = screen.getByTestId('adhkar-card');
  expect(button.props.accessibilityLabel).toMatch(/^حصن المسلم، /);
  expect(screen.getAllByText('حصن المسلم')).toHaveLength(1);
  expect(screen.queryByText('Fortress of the Muslim')).toBeNull();
  expect(line()).toBe(`أذكار الصباح · 0 من ${morning.length}`);
  expect(StyleSheet.flatten(screen.getByTestId('adhkar-card-row').props.style).direction).toBe('rtl');
});

it('the SwiftUI card says the same and opens the same chapter', async () => {
  await render(<AdhkarSwift />);
  expect(line()).toBe(`Morning adhkar · 0 of ${morning.length}`);
  const button = screen.getByRole('button', { name: `Fortress of the Muslim, Morning adhkar · 0 of ${morning.length}` });
  await fireEvent.press(button);
  expect(router.push).toHaveBeenCalledWith({ pathname: '/adhkar/[id]', params: { id: '27', slot: 'morning' } });
});

/** The phone's time zone, as the prayer feature reads it. */
const inTimeZone = (timeZone: string) => {
  const real = Intl.DateTimeFormat.prototype.resolvedOptions;
  jest.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockImplementation(function (this: Intl.DateTimeFormat) {
    return { ...real.call(this), timeZone };
  });
};

describe('whose prayer times', () => {
  afterEach(() => jest.restoreAllMocks());

  it('denied location (the London fallback) offers the book, not London\'s morning', async () => {
    inTimeZone('Pacific/Fiji'); // no city in this zone: the London default is no one's
    mockDeviceLocationActive = false;
    await render(<AdhkarCard />);
    expect(screen.getByText('132 chapters')).toBeTruthy();
    expect(screen.queryByText(/Morning adhkar/)).toBeNull();
  });

  it('denied location offers the last chapter opened', async () => {
    inTimeZone('Pacific/Fiji');
    mockDeviceLocationActive = false;
    useAdhkar.setState({ lastOpened: 1 });
    await render(<AdhkarCard />);
    expect(line()).toMatch(/^Supplications for when you wake up · 0 of \d+$/);
  });

  it('denied location in a zone with a city offers the morning slot from that city\'s approximate times', async () => {
    inTimeZone('Asia/Dubai');
    mockDeviceLocationActive = false;
    await render(<AdhkarCard />);
    expect(line()).toBe(`Morning adhkar · 0 of ${morning.length}`);
  });

  it('approximate times never offer the after-salah window: just after Fajr it is still the morning', async () => {
    inTimeZone('Asia/Dubai');
    mockDeviceLocationActive = false;
    mockPrayer = () => ({ times: TIMES, location: HERE, now: at(5, 35) });
    await render(<AdhkarCard />);
    expect(screen.queryByText(/After salah/)).toBeNull();
    expect(line()).toBe(`Morning adhkar · 0 of ${morning.length}`);
  });

  it('a chosen city counts: the morning slot is offered', async () => {
    usePrayerSettings.setState({ useDeviceLocation: false });
    mockDeviceLocationActive = false;
    await render(<AdhkarCard />);
    expect(line()).toBe(`Morning adhkar · 0 of ${morning.length}`);
  });

  it('a live device location counts: the morning slot is offered', async () => {
    mockDeviceLocationActive = true;
    await render(<AdhkarCard />);
    expect(line()).toBe(`Morning adhkar · 0 of ${morning.length}`);
  });
});

describe('the other slots', () => {
  const afterFajr = visibleItems(chapterById(25)!, 'fajr');

  it('just after Fajr offers the after-salah adhkar in the fajr slot', async () => {
    mockPrayer = () => ({ times: TIMES, location: HERE, now: at(5, 35) });
    await render(<AdhkarCard />);
    expect(line()).toBe(`After salah · 0 of ${afterFajr.length}`);
    await fireEvent.press(screen.getByTestId('adhkar-card'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/adhkar/[id]', params: { id: '25', slot: 'fajr' } });
  });

  it('after Fajr counts an item done at Fajr\'s own count, under the fajr key', async () => {
    const item = chapterById(25)!.items.find((i) => i.countBySlot?.fajr)!;
    const key = progressKey(localDay(at(5, 35)), 25, 'fajr');
    mockPrayer = () => ({ times: TIMES, location: HERE, now: at(5, 35) });
    useAdhkar.setState({ progress: { [key]: { [item.id]: total(stepsFor(item, null)) } } });
    const first = await render(<AdhkarCard />);
    expect(line()).toBe(`After salah · 0 of ${afterFajr.length}`);
    await first.unmount();

    useAdhkar.setState({ progress: { [key]: { [item.id]: total(stepsFor(item, 'fajr')) } } });
    await render(<AdhkarCard />);
    expect(stepsFor(item, 'fajr')).not.toEqual(stepsFor(item, null));
    expect(line()).toBe(`After salah · 1 of ${afterFajr.length}`);
  });

  it('in the afternoon offers the evening adhkar', async () => {
    const evening = visibleItems(chapterById(27)!, 'evening');
    mockPrayer = () => ({ times: TIMES, location: HERE, now: at(16) });
    await render(<AdhkarCard />);
    expect(line()).toBe(`Evening adhkar · 0 of ${evening.length}`);
    await fireEvent.press(screen.getByTestId('adhkar-card'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/adhkar/[id]', params: { id: '27', slot: 'evening' } });
  });
});

describe('the day begins at Fajr', () => {
  it('Before sleep finished at 22:00 is still done at 00:30', async () => {
    const sleep = visibleItems(chapterById(28)!, null);
    const key = progressKey('2026-12-15', 28, null);
    useAdhkar.setState({ progress: { [key]: Object.fromEntries(sleep.map((i) => [i.id, total(stepsFor(i, null))])) } });
    const tomorrow = (h: number, m = 0) => new Date(2026, 11, 16, h, m);
    const times16 = wallClock({ Fajr: tomorrow(5, 31), Dhuhr: tomorrow(12, 15), Asr: tomorrow(15), Maghrib: tomorrow(17, 40), Isha: tomorrow(19, 10) });
    mockPrayer = () => ({ times: times16, location: HERE, now: tomorrow(0, 30) });
    await render(<AdhkarCard />);
    expect(screen.getByText('Before sleep done')).toBeTruthy();
  });
});

it('a cold start at 00:30 still reads Before sleep (finished at 22:00) as done', async () => {
  const sleep = visibleItems(chapterById(28)!, null);
  const key = progressKey('2026-12-15', 28, null);
  const done = Object.fromEntries(sleep.map((i) => [i.id, total(stepsFor(i, null))]));
  const tomorrow = (h: number, m = 0) => new Date(2026, 11, 16, h, m);
  jest.useFakeTimers({ now: tomorrow(0, 30), doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval', 'queueMicrotask'] });
  try {
    // Clear memory first: a setState persists, so it must not overwrite what storage holds.
    useAdhkar.setState({ progress: {} });
    await AsyncStorage.setItem('jariya.adhkar', JSON.stringify({ state: { progress: { [key]: done } }, version: 1 }));
    await useAdhkar.persist.rehydrate();
    expect(useAdhkar.getState().progress[key]).toEqual(done);
    const times16 = wallClock({ Fajr: tomorrow(5, 31), Dhuhr: tomorrow(12, 15), Asr: tomorrow(15), Maghrib: tomorrow(17, 40), Isha: tomorrow(19, 10) });
    mockPrayer = () => ({ times: times16, location: HERE, now: tomorrow(0, 30) });
    await render(<AdhkarCard />);
    expect(screen.getByText('Before sleep done')).toBeTruthy();
  } finally {
    jest.useRealTimers();
  }
});

it('the SwiftUI card opens the whole book on a long press', async () => {
  await render(<AdhkarSwift />);
  await fireEvent(screen.getByTestId('adhkar-card'), 'longPress');
  expect(router.push).toHaveBeenCalledWith('/adhkar');
  expect(haptics.reveal).toHaveBeenCalledTimes(1);
});

it('after a failure, the card tries the prayer times again on a new day', async () => {
  const notTimers = ['nextTick', 'setImmediate', 'clearImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback', 'performance', 'hrtime'] as const;
  jest.useFakeTimers({ doNotFake: [...notTimers], now: at(8) });
  try {
    mockPrayer = () => {
      throw new Error('no location');
    };
    const view = await render(<AdhkarCard />);
    expect(screen.getByText('132 chapters')).toBeTruthy();

    mockPrayer = () => ({ times: TIMES, location: HERE, now: at(8) });
    await view.rerender(<AdhkarCard />);
    expect(screen.getByText('132 chapters')).toBeTruthy();

    jest.setSystemTime(new Date(2026, 11, 16, 8));
    await view.rerender(<AdhkarCard />);
    expect(line()).toBe(`Morning adhkar · 0 of ${morning.length}`);
  } finally {
    jest.useRealTimers();
  }
});

describe('the portal: the small door to the chapters', () => {
  it('opens the book with the tick of a button, and leaves the card\'s own tap alone', async () => {
    await render(<AdhkarCard />);
    await fireEvent.press(screen.getByRole('button', { name: 'All chapters' }));
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith('/adhkar');
    expect(haptics.select).toHaveBeenCalledTimes(1);
    expect(haptics.reveal).not.toHaveBeenCalled();
  });

  it('is a button of its own beside the card, not inside it', async () => {
    await render(<AdhkarCard />);
    const card = screen.getByTestId('adhkar-card');
    const portal = screen.getByTestId('adhkar-portal');
    expect(screen.getAllByRole('button')).toHaveLength(2);
    expect(within(card).queryByTestId('adhkar-portal')).toBeNull();
    const hit = StyleSheet.flatten(portal.props.style);
    expect(hit.width).toBeGreaterThanOrEqual(44);
    expect(hit.minHeight).toBeGreaterThanOrEqual(44);
  });

  it('is there when the card offers the whole book too', async () => {
    mockPrayer = () => ({ times: null, location: null, now: at(8) });
    await render(<AdhkarCard />);
    await fireEvent.press(screen.getByTestId('adhkar-portal'));
    expect(router.push).toHaveBeenCalledWith('/adhkar');
  });

  it('ar interface: reads كل الأبواب', async () => {
    useInterfaceLanguage.setState({ account: 'ar', byLearner: {} });
    await render(<AdhkarCard />);
    expect(screen.getByRole('button', { name: 'كل الأبواب' })).toBeTruthy();
  });

  it('the SwiftUI card has the same door', async () => {
    await render(<AdhkarSwift />);
    await fireEvent.press(screen.getByRole('button', { name: 'All chapters' }));
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith('/adhkar');
    expect(haptics.select).toHaveBeenCalledTimes(1);
  });
});

describe('the medallion', () => {
  // The medallion is decoration, hidden from screen readers, so the queries must ask for hidden elements.
  const hidden = { includeHiddenElements: true };
  const petalsShown = () => ({
    gilt: screen.queryAllByTestId('rosette-gilt', hidden).length > 0,
    plain: screen.queryAllByTestId('rosette-plain', hidden).length > 0,
  });
  const doneFirst = (n: number) => ({
    [progressKey(localDay(at(8)), 27, 'morning')]: Object.fromEntries(morning.slice(0, n).map((i) => [i.id, total(stepsFor(i, 'morning'))])),
  });

  it('starts with no petal gilt', async () => {
    await render(<AdhkarCard />);
    expect(petalsShown()).toEqual({ gilt: false, plain: true });
  });

  it('gilds petals as adhkar are finished', async () => {
    useAdhkar.setState({ progress: doneFirst(3) });
    await render(<AdhkarCard />);
    expect(petalsShown()).toEqual({ gilt: true, plain: true });
  });

  it('is all gold once the part is done, and not one dhikr sooner', async () => {
    useAdhkar.setState({ progress: doneFirst(morning.length - 1) });
    const first = await render(<AdhkarCard />);
    expect(petalsShown()).toEqual({ gilt: true, plain: true });
    await first.unmount();
    useAdhkar.setState({ progress: doneFirst(morning.length) });
    await render(<AdhkarCard />);
    expect(petalsShown()).toEqual({ gilt: true, plain: false });
  });

  it('is hidden from screen readers: the line already says the count', async () => {
    await render(<AdhkarCard />);
    expect(screen.getByTestId('rosette-plain', hidden)).toBeTruthy();
    expect(screen.queryByTestId('rosette-plain')).toBeNull();
  });

  it('claims no progress when the card offers the whole book', async () => {
    mockPrayer = () => ({ times: null, location: null, now: at(8) });
    await render(<AdhkarCard />);
    expect(petalsShown()).toEqual({ gilt: false, plain: true });
    expect(screen.queryByTestId('adhkar-card-count')).toBeNull();
  });

  it('the iPhone card draws the same medallion', async () => {
    useAdhkar.setState({ progress: doneFirst(3) });
    await render(<AdhkarSwift />);
    expect(petalsShown()).toEqual({ gilt: true, plain: true });
  });
});

it.each([390, 375, 360, 340, 320])('the Arabic title keeps to one line at every text size on a %s-point screen', (width) => {
  const small = width < 340;
  const beside = small ? width - 40 - 70 - 3 - 74 - 20 : width - 40 - 84 - 3 - 86 - 26;
  const stacked = width - 40 - (small ? 70 : 84) - 32;
  for (const room of [beside, stacked]) {
    const { size, maxScale } = titleFit(room, small ? 22 : 25);
    expect(maxScale).toBeGreaterThanOrEqual(1);
    expect(size).toBeGreaterThanOrEqual(19);
    // As wide as it was seen drawn: 5.15 times its size, with letter widths rounded to whole pixels.
    expect(5.15 * size * maxScale).toBeLessThanOrEqual(room);
  }
});
