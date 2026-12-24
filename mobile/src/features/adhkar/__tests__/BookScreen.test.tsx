import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Dimensions, processColor, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import BookScreen from '../../../../app/adhkar/index';
import { useInterfaceLanguage } from '../../../i18n/store';
import { haptics } from '../../../haptics';
import { localDay, progressKey, useAdhkar } from '../../../state/adhkar';
import { useAdhkarBook } from '../../../state/adhkarBook';
import { useJariya } from '../../../theme/theme';
import { usePrayerSettings } from '../../prayer/settings';
import { BOOK_TEXT, bookTextLine } from '../bookFace';
import { HISN } from '../hisn.generated';
import { SHELVES } from '../shelves';
import { chapterById, chapterTitleEn, stepsFor, visibleItems } from '../logic';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true), replace: jest.fn() } }));

jest.mock('../../../haptics', () => ({ haptics: { reveal: jest.fn(), select: jest.fn(), tick: jest.fn(), success: jest.fn() } }));

const at = (h: number, m = 0) => new Date(2026, 11, 15, h, m);
// Prayer times in the shape the prayer feature gives them: the city's clock in a Date's UTC fields.
const HERE = { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };
const wallClock = <T extends Record<string, Date>>(times: T): T =>
  Object.fromEntries(
    Object.entries(times).map(([k, d]) => [k, new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()))]),
  ) as T;
const TIMES = wallClock({ Fajr: at(5, 30), Dhuhr: at(12, 15), Asr: at(15, 0), Maghrib: at(17, 40), Isha: at(19, 10) });
const NO_TIMES = () => ({ times: null, location: null, now: at(8) });
let mockPrayer: () => unknown = () => ({ times: TIMES, location: HERE, now: at(8) });
jest.mock('../../prayer/usePrayerData', () => ({ usePrayerData: () => mockPrayer() }));
jest.mock('../../prayer/location', () => ({ usePrayerLocation: () => ({ deviceLocationActive: true }) }));

// Records which arrow an icon draws and whether it would still flip with the native layout direction.
jest.mock('../../../ui/icons', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    ...jest.requireActual('../../../ui/icons'),
    Icon: ({ name, mirror = true }: { name: string; mirror?: boolean }) => <Text testID="icon" accessibilityHint={`${name}${mirror ? ' mirrored' : ''}`} />,
  };
});
const arrowIn = (el: Parameters<typeof within>[0]) => within(el).getByTestId('icon').props.accessibilityHint as string;

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const Book = () => (
  <SafeAreaProvider initialMetrics={metrics}>
    <BookScreen />
  </SafeAreaProvider>
);

const first = HISN[0]!;
const sleep = chapterById(28)!;
const morning = visibleItems(chapterById(27)!, 'morning');
const TODAY = localDay(at(8));
/** Every dhikr of a chapter counted right through, as the book's own (no slot) tally keeps it. */
const allTaps = (chapterId: number) =>
  Object.fromEntries(chapterById(chapterId)!.items.map((i) => [i.id, stepsFor(i, null).reduce((a, b) => a + b, 0)]));
const hidden = { includeHiddenElements: true };

beforeEach(() => {
  jest.clearAllMocks();
  mockPrayer = () => ({ times: TIMES, location: HERE, now: at(8) });
  usePrayerSettings.setState({ useDeviceLocation: true });
  useAdhkar.setState({ favourites: [], progress: {}, lastOpened: null });
  useInterfaceLanguage.setState({ account: 'en', byLearner: {} });
  // Most of this file reads the plain list; the shelves have their own describe below.
  useAdhkarBook.setState({ arrangement: 'order' });
});

it('shows the book title and every chapter, with no Favourites section when there are none', async () => {
  await render(<Book />);
  expect(screen.getAllByText('Fortress of the Muslim').length).toBeGreaterThan(0);
  expect(screen.queryByText('Favourites')).toBeNull();
  expect(screen.getByText('132 chapters')).toBeTruthy();
  expect(screen.getByTestId(`adhkar-row-all-${first.id}`)).toBeTruthy();
});

it('a row shows the book number, English title, Arabic title in the book’s face, and how many adhkar', async () => {
  await render(<Book />);
  const row = within(screen.getByTestId(`adhkar-row-all-${first.id}`));
  expect(row.getByText('1')).toBeTruthy(); // its place in the book, not the hisnmuslim id
  expect(row.getByText(chapterTitleEn(first))).toBeTruthy();
  const ar = StyleSheet.flatten(row.getByText(first.titleAr).props.style);
  expect(ar.fontFamily).toBe(BOOK_TEXT);
  expect(ar.lineHeight).toBeGreaterThanOrEqual(bookTextLine(ar.fontSize));
  const n = first.items.length;
  expect(row.getByText(n === 1 ? '1 dhikr' : `${n} adhkar`)).toBeTruthy();
});

it('shows Favourites first, in book order, then all chapters', async () => {
  useAdhkar.setState({ favourites: [28, 1] });
  await render(<Book />);
  expect(screen.getByText('Favourites')).toBeTruthy();
  expect(screen.getByText('132 chapters')).toBeTruthy();
  const favRows = screen.getAllByTestId(/^adhkar-row-fav-/).map((r) => r.props.testID);
  expect(favRows).toEqual(['adhkar-row-fav-1', 'adhkar-row-fav-28']);
  // The favourite's row keeps its place in the book.
  expect(within(screen.getByTestId('adhkar-row-fav-28')).getByText(String(HISN.indexOf(sleep) + 1))).toBeTruthy();
  expect(screen.getByTestId(`adhkar-row-all-${first.id}`)).toBeTruthy();
});

it('tapping a row opens the chapter with no slot', async () => {
  await render(<Book />);
  await fireEvent.press(screen.getByLabelText(new RegExp(`^1\\. ${chapterTitleEn(first)}`)));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/adhkar/[id]', params: { id: String(first.id) } });
});

it('the star adds and removes a favourite', async () => {
  await render(<Book />);
  const row = within(screen.getByTestId(`adhkar-row-all-${first.id}`));
  await fireEvent.press(row.getByLabelText('Add to favourites'));
  expect(useAdhkar.getState().favourites).toEqual([first.id]);
  expect(screen.getByText('Favourites')).toBeTruthy();
  await fireEvent.press(within(screen.getByTestId(`adhkar-row-all-${first.id}`)).getByLabelText('Remove from favourites'));
  expect(useAdhkar.getState().favourites).toEqual([]);
});

it('search narrows the list, hides Favourites, and can be cleared', async () => {
  useAdhkar.setState({ favourites: [1] });
  await render(<Book />);
  const field = screen.getByLabelText('Search the book');
  await fireEvent.changeText(field, 'sleep');
  expect(screen.queryByText('Favourites')).toBeNull();
  expect(screen.getByTestId('adhkar-row-all-28')).toBeTruthy();
  expect(screen.queryByTestId(`adhkar-row-all-${first.id}`)).toBeNull();
  await fireEvent.press(screen.getByLabelText('Clear the search'));
  expect(screen.getByLabelText('Search the book').props.value).toBe('');
  expect(screen.getByText('Favourites')).toBeTruthy();
});

it('says so when no chapter matches', async () => {
  await render(<Book />);
  await fireEvent.changeText(screen.getByLabelText('Search the book'), 'zzqx');
  expect(screen.getByText('No chapter matches.')).toBeTruthy();
  expect(screen.queryByTestId(/^adhkar-row-/)).toBeNull();
});

it('finds a chapter by its Arabic title typed without harakat', async () => {
  await render(<Book />);
  await fireEvent.changeText(screen.getByLabelText('Search the book'), 'اذكار النوم');
  expect(screen.getByTestId('adhkar-row-all-28')).toBeTruthy();
});

it('finds a chapter by what its adhkar say and shows the matching words under its title', async () => {
  await render(<Book />);
  await fireEvent.changeText(screen.getByLabelText('Search the book'), 'ahyana');
  const row = screen.getByTestId('adhkar-row-all-1');
  expect(within(row).getByTestId('adhkar-row-note').props.children).toMatch(/ahyana/i);
  // A title match needs no note.
  await fireEvent.changeText(screen.getByLabelText('Search the book'), 'before sleeping');
  expect(within(screen.getByTestId('adhkar-row-all-28')).queryByTestId('adhkar-row-note')).toBeNull();
});

it('says "In the Arabic text" for a match in the Arabic, without showing any of it', async () => {
  const text = chapterById(27)!.items.flatMap((i) => i.parts).find((p) => p.kind === 'text')!;
  const words = (text.kind === 'text' ? text.ar : '').replace(/[ً-ْٰ]/g, '').split(/\s+/);
  await render(<Book />);
  await fireEvent.changeText(screen.getByLabelText('Search the book'), words.slice(1, 4).join(' '));
  expect(within(screen.getByTestId('adhkar-row-all-27')).getByTestId('adhkar-row-note').props.children).toBe('In the Arabic text');
});

it('in the Arabic interface a row leads with the Arabic title', async () => {
  useInterfaceLanguage.setState({ account: 'ar', byLearner: {} });
  await render(<Book />);
  const row = screen.getByTestId(`adhkar-row-all-${first.id}`);
  const label: string = within(row).getByRole('button', { name: new RegExp(first.titleAr) }).props.accessibilityLabel;
  expect(label.startsWith(`1. ${first.titleAr}`)).toBe(true);
  const texts = within(row).getAllByText(/.+/).map((t) => t.props.children);
  expect(texts.indexOf(first.titleAr)).toBeLessThan(texts.indexOf(chapterTitleEn(first)));
});

describe('the back arrow follows the interface language, not the native layout direction', () => {
  it('points left in English', async () => {
    await render(<Book />);
    expect(arrowIn(screen.getByTestId('adhkar-back'))).toBe('back');
  });

  it('points right in Arabic, even before a restart flips the native layout', async () => {
    useInterfaceLanguage.setState({ account: 'ar', byLearner: {} });
    await render(<Book />);
    expect(arrowIn(screen.getByTestId('adhkar-back'))).toBe('chevron');
  });
});

describe('the number column at large text sizes', () => {
  const setFontScale = (fontScale: number) => {
    const m = { width: 390, height: 844, scale: 3, fontScale };
    Dimensions.set({ window: m, screen: m });
  };
  afterEach(() => setFontScale(1));
  const numberText = (id: number) => within(screen.getByTestId(`adhkar-row-all-${id}`)).getByTestId('adhkar-number');

  it.each([1, 1.4, 2, 3])('gives the number one line and room for "132" at %sx, and the divider starts where the titles do', async (scale) => {
    setFontScale(scale);
    await render(<Book />);
    // Every row shares one column width (the list draws its later rows in batches).
    const second = HISN[1]!;
    const n = numberText(second.id);
    expect(n.props.numberOfLines).toBe(1);
    const grown = 40 * Math.min(scale, 2); // "132" fits 40pt at 1x; the text stops growing at 2x
    expect(StyleSheet.flatten(n.parent!.props.style).width).toBeCloseTo(grown);
    const divider = within(screen.getByTestId(`adhkar-row-all-${second.id}`)).getByTestId('adhkar-divider');
    expect(StyleSheet.flatten(divider.props.style).marginStart).toBeCloseTo(grown + 12);
  });
});

describe('a chapter row on a narrow phone', () => {
  const setWindow = (width: number, fontScale: number) => {
    const m = { width, height: 844, scale: 3, fontScale };
    Dimensions.set({ window: m, screen: m });
  };
  afterEach(() => setWindow(390, 1));

  it.each([
    [320, 2, 'column'],
    [320, 1, 'row'],
    [390, 1.5, 'row'],
  ])('at %s wide and %sx text lays its number and title out as a %s', async (width, scale, direction) => {
    setWindow(width, scale);
    await render(<Book />);
    const titles = within(screen.getByTestId(`adhkar-row-all-${HISN[1]!.id}`)).getByTestId('adhkar-row-titles');
    expect(StyleSheet.flatten(titles.parent!.props.style).flexDirection).toBe(direction);
  });
});

it('taps on a row land while the search keyboard is up', async () => {
  await render(<Book />);
  expect(screen.getByTestId('large-title-scroll').props.keyboardShouldPersistTaps).toBe('handled');
});

describe('the title page', () => {
  it('stands the Arabic title in the arch on one line, shrinking it to fit rather than clipping it', async () => {
    await render(<Book />);
    const title = screen.getByText('حصن المسلم');
    expect(title.props.numberOfLines).toBe(1);
    expect(title.props.adjustsFontSizeToFit).toBe(true);
    expect(screen.getByRole('header', { name: 'Fortress of the Muslim' })).toBeTruthy();
  });
});

describe('the "For now" card', () => {
  it('offers the part of the book this moment calls for, and opens it', async () => {
    await render(<Book />);
    const card = screen.getByTestId('adhkar-for-now');
    expect(card.props.accessibilityLabel).toBe(`For now, Morning adhkar · 0 of ${morning.length}`);
    expect(within(card).getByText('For now')).toBeTruthy();
    await fireEvent.press(card);
    expect(router.push).toHaveBeenCalledWith({ pathname: '/adhkar/[id]', params: { id: '27', slot: 'morning' } });
    expect(haptics.select).toHaveBeenCalledTimes(1);
  });

  it('gilds the medallion as adhkar are done', async () => {
    useAdhkar.setState({
      progress: { [progressKey(TODAY, 27, 'morning')]: Object.fromEntries(morning.slice(0, 2).map((i) => [i.id, 999])) },
    });
    await render(<Book />);
    const card = screen.getByTestId('adhkar-for-now');
    expect(within(card).getByTestId('adhkar-for-now-rosette', hidden)).toBeTruthy();
    expect(within(card).queryAllByTestId('rosette-gilt', hidden).length).toBeGreaterThan(0);
    expect(within(card).getByTestId('rosette-plain', hidden)).toBeTruthy();
  });

  it('steps aside while searching', async () => {
    await render(<Book />);
    await fireEvent.changeText(screen.getByTestId('adhkar-search'), 'sleep');
    expect(screen.queryByTestId('adhkar-for-now')).toBeNull();
  });

  it('is not shown when there is nothing to suggest', async () => {
    mockPrayer = NO_TIMES;
    await render(<Book />);
    expect(screen.queryByTestId('adhkar-for-now')).toBeNull();
    expect(screen.getByText('132 chapters')).toBeTruthy();
  });

  it('without prayer times, offers the chapter last opened as where the Learner left off', async () => {
    mockPrayer = NO_TIMES;
    useAdhkar.setState({ lastOpened: 28 });
    await render(<Book />);
    const card = screen.getByTestId('adhkar-for-now');
    expect(within(card).getByText('Where you left off')).toBeTruthy();
    await fireEvent.press(card);
    expect(router.push).toHaveBeenCalledWith({ pathname: '/adhkar/[id]', params: { id: '28' } });
  });

  it('still lists the book when the prayer times cannot be read at all', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockPrayer = () => {
      throw new Error('no location');
    };
    await render(<Book />);
    expect(screen.getByText('132 chapters')).toBeTruthy();
    expect(screen.getByTestId(`adhkar-row-all-${first.id}`)).toBeTruthy();
    jest.restoreAllMocks();
  });
});

describe('favourite tiles', () => {
  it('a tile opens its chapter', async () => {
    useAdhkar.setState({ favourites: [28] });
    await render(<Book />);
    const tile = screen.getByTestId('adhkar-row-fav-28');
    await fireEvent.press(within(tile).getByRole('button', { name: new RegExp(`^${HISN.indexOf(sleep) + 1}\\. `) }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/adhkar/[id]', params: { id: '28' } });
    expect(haptics.select).toHaveBeenCalledTimes(1);
  });

  it('the star on a tile takes it out of the favourites, and the section goes with the last one', async () => {
    useAdhkar.setState({ favourites: [28] });
    await render(<Book />);
    await fireEvent.press(within(screen.getByTestId('adhkar-row-fav-28')).getByLabelText('Remove from favourites'));
    expect(useAdhkar.getState().favourites).toEqual([]);
    expect(screen.queryByTestId('adhkar-row-fav-28')).toBeNull();
    expect(screen.queryByText('Favourites')).toBeNull();
    expect(router.push).not.toHaveBeenCalled();
  });

  it('the tile star is a full-size target', async () => {
    useAdhkar.setState({ favourites: [28] });
    await render(<Book />);
    const star = StyleSheet.flatten(within(screen.getByTestId('adhkar-row-fav-28')).getByLabelText('Remove from favourites').props.style);
    expect(star.width).toBeGreaterThanOrEqual(44);
    expect(star.height).toBeGreaterThanOrEqual(44);
  });
});

describe('a chapter done today', () => {
  it('is marked in its row and read out as done', async () => {
    useAdhkar.setState({ progress: { [progressKey(TODAY, first.id, null)]: allTaps(first.id) } });
    await render(<Book />);
    const row = screen.getByTestId(`adhkar-row-all-${first.id}`);
    expect(within(row).getByTestId('adhkar-row-done')).toBeTruthy();
    expect(within(row).getByLabelText(new RegExp(`^1\\. ${chapterTitleEn(first)}.*, done today$`))).toBeTruthy();
    expect(screen.getAllByTestId('adhkar-row-done')).toHaveLength(1);
  });

  it('draws its badge and the filled favourite stars in the readable gold, not the decorative one', async () => {
    useAdhkar.setState({
      favourites: [first.id],
      progress: { [progressKey(TODAY, first.id, null)]: allTaps(first.id) },
    });
    const { result } = await renderHook(() => useJariya());
    const { gold, goldText } = result.current;
    expect(goldText).not.toBe(gold);
    await render(<Book />);
    const badge = StyleSheet.flatten(screen.getByTestId('adhkar-row-done').props.style);
    expect(badge.backgroundColor).toBe(goldText);
    // The filled stars (tile, section heading and row) are SVG paths filled with the same colour.
    const filledWith = (color: string) => {
      let n = 0;
      const walk = (node: unknown): void => {
        if (Array.isArray(node)) return node.forEach(walk);
        if (node == null || typeof node !== 'object') return;
        const { props, children } = node as { props?: Record<string, unknown>; children?: unknown };
        const paint = (v: unknown) => (v as { payload?: unknown } | null)?.payload;
        if (paint(props?.fill) === processColor(color) && paint(props?.stroke) === processColor(color)) n++;
        walk(children);
      };
      walk(screen.toJSON());
      return n;
    };
    expect(filledWith(goldText)).toBeGreaterThanOrEqual(2);
    expect(filledWith(gold)).toBe(0);
  });

  it("shows chapter 27's morning and evening apart, each ticked once read through", async () => {
    const slotTaps = (slot: 'morning' | 'evening') =>
      Object.fromEntries(visibleItems(chapterById(27)!, slot).map((i) => [i.id, 999]));
    await render(<Book />);
    // Row 27 is below the first screenful, which the list does not draw until it is scrolled to.
    await fireEvent.changeText(screen.getByLabelText('Search the book'), chapterTitleEn(chapterById(27)!));
    const row = screen.getByTestId('adhkar-row-all-27');
    // Both marks are always there, quiet, with no tick.
    expect(within(within(row).getByTestId('adhkar-slot-morning')).getByText('Morning')).toBeTruthy();
    expect(within(within(row).getByTestId('adhkar-slot-evening')).getByText('Evening')).toBeTruthy();
    expect(within(within(row).getByTestId('adhkar-row-slots')).queryByTestId('icon')).toBeNull();
    // Only chapter 27 has them.
    expect(screen.getAllByTestId('adhkar-row-slots')).toHaveLength(1);
    await act(async () => {
      useAdhkar.setState({ progress: { [progressKey(TODAY, 27, 'morning')]: slotTaps('morning') } });
    });
    expect(within(screen.getByTestId('adhkar-slot-morning')).queryByTestId('icon')).toBeTruthy();
    expect(within(screen.getByTestId('adhkar-slot-evening')).queryByTestId('icon')).toBeNull();
    // The row reads the same out loud, and the slot's own tally does not make the whole chapter done.
    expect(within(screen.getByTestId('adhkar-row-all-27')).getByLabelText(/Morning adhkar done$/)).toBeTruthy();
    expect(screen.queryByTestId('adhkar-row-done')).toBeNull();
    await act(async () => {
      useAdhkar.setState({
        progress: {
          [progressKey(TODAY, 27, 'morning')]: slotTaps('morning'),
          [progressKey(TODAY, 27, 'evening')]: slotTaps('evening'),
        },
      });
    });
    expect(within(screen.getByTestId('adhkar-slot-evening')).queryByTestId('icon')).toBeTruthy();
    expect(within(screen.getByTestId('adhkar-row-all-27')).getByLabelText(/Morning adhkar done\. Evening adhkar done$/)).toBeTruthy();
  });

  it('is not marked while a dhikr is still left', async () => {
    const taps = allTaps(sleep.id);
    delete taps[sleep.items[0]!.id];
    useAdhkar.setState({ progress: { [progressKey(TODAY, sleep.id, null)]: taps } });
    await render(<Book />);
    expect(screen.queryByTestId('adhkar-row-done')).toBeNull();
  });

  it("is not marked from yesterday's count, nor from a slot's own count", async () => {
    useAdhkar.setState({
      progress: {
        [progressKey('2026-12-14', first.id, null)]: allTaps(first.id),
        [progressKey(TODAY, 27, 'morning')]: allTaps(27),
      },
    });
    await render(<Book />);
    expect(screen.queryByTestId('adhkar-row-done')).toBeNull();
  });

  it('is marked as soon as its last dhikr is counted, with the book already open', async () => {
    await render(<Book />);
    expect(screen.queryByTestId('adhkar-row-done')).toBeNull();
    await act(async () => {
      useAdhkar.setState({ progress: { [progressKey(TODAY, first.id, null)]: allTaps(first.id) } });
    });
    expect(within(screen.getByTestId(`adhkar-row-all-${first.id}`)).getByTestId('adhkar-row-done')).toBeTruthy();
  });
});

describe('the shelves', () => {
  beforeEach(() => useAdhkarBook.setState({ arrangement: 'moment' }));
  const header = (key: string) => screen.getByTestId(`adhkar-shelf-${key}`);

  it('lists the shelves by moment (the list draws the first eight; the rest come as it scrolls), each with its name and chapter count, and no flat heading', async () => {
    await render(<Book />);
    expect(screen.getAllByTestId(/^adhkar-shelf-/).length).toBeGreaterThanOrEqual(8);
    expect(screen.queryByText('132 chapters')).toBeNull();
    expect(within(header('dayNight')).getByText('Day and night')).toBeTruthy();
    expect(within(header('dayNight')).getByText('6 chapters')).toBeTruthy();
    expect(screen.getByTestId('adhkar-arrangement')).toBeTruthy();
  });

  it('opens the shelf holding the chapter suggested for now, and keeps the rest closed', async () => {
    // 08:00 suggests chapter 27, on the Day and night shelf.
    await render(<Book />);
    expect(header('dayNight').props.accessibilityState).toMatchObject({ expanded: true });
    expect(header('prayer').props.accessibilityState).toMatchObject({ expanded: false });
    expect(screen.getByTestId('adhkar-row-all-27')).toBeTruthy();
    expect(screen.queryByTestId('adhkar-row-all-16')).toBeNull();
  });

  it('opens and closes a shelf when its header is pressed', async () => {
    await render(<Book />);
    await fireEvent.press(header('prayer'));
    expect(header('prayer').props.accessibilityState).toMatchObject({ expanded: true });
    expect(screen.getByTestId('adhkar-row-all-16')).toBeTruthy();
    await fireEvent.press(header('prayer'));
    expect(screen.queryByTestId('adhkar-row-all-16')).toBeNull();
    // The shelf that opened itself can be closed too.
    await fireEvent.press(header('dayNight'));
    expect(screen.queryByTestId('adhkar-row-all-27')).toBeNull();
  });

  it('gives each shelf header a button label, a 56pt target and a chevron that does not flip by itself', async () => {
    await render(<Book />);
    const h = header('hardship');
    expect(h.props.accessibilityRole).toBe('button');
    expect(h.props.accessibilityLabel).toBe(`Hardship and refuge, ${SHELVES.find((x) => x.key === 'hardship')!.chapters.length} chapters`);
    expect(StyleSheet.flatten(h.props.style).minHeight).toBeGreaterThanOrEqual(56);
    expect(arrowIn(h)).toBe('chevron');
  });

  it('switches to one numbered list in the book’s order and remembers the choice', async () => {
    await render(<Book />);
    await fireEvent.press(screen.getByRole('radio', { name: 'In order' }));
    expect(useAdhkarBook.getState().arrangement).toBe('order');
    expect(screen.queryByTestId('adhkar-shelf-prayer')).toBeNull();
    expect(screen.getByText('132 chapters')).toBeTruthy();
    expect(screen.getByTestId('adhkar-row-all-1')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'By moment' }));
    expect(useAdhkarBook.getState().arrangement).toBe('moment');
  });

  it('shows search results as one flat list, shelves or not', async () => {
    await render(<Book />);
    await fireEvent.changeText(screen.getByLabelText('Search the book'), 'before sleeping');
    expect(screen.queryByTestId('adhkar-shelf-dayNight')).toBeNull();
    expect(screen.queryByTestId('adhkar-arrangement')).toBeNull();
    expect(screen.getByTestId('adhkar-row-all-28')).toBeTruthy();
  });

  it('is one scrolling list, so the 132 chapters are not all drawn at once', async () => {
    useAdhkarBook.setState({ arrangement: 'order' });
    await render(<Book />);
    expect(screen.getAllByTestId('large-title-scroll')).toHaveLength(1);
    expect(screen.getAllByTestId(/^adhkar-row-all-/).length).toBeLessThan(132);
  });
});
