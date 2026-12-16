import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Dimensions, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import BookScreen from '../../../../app/adhkar/index';
import { useInterfaceLanguage } from '../../../i18n/store';
import { useAdhkar } from '../../../state/adhkar';
import { HISN } from '../hisn.generated';
import { chapterById, chapterTitleEn } from '../logic';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true), replace: jest.fn() } }));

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

beforeEach(() => {
  jest.clearAllMocks();
  useAdhkar.setState({ favourites: [], progress: {}, lastOpened: null });
  useInterfaceLanguage.setState({ account: 'en', byLearner: {} });
});

it('shows the book title and every chapter, with no Favourites section when there are none', async () => {
  await render(<Book />);
  expect(screen.getAllByText('Fortress of the Muslim').length).toBeGreaterThan(0);
  expect(screen.queryByText('Favourites')).toBeNull();
  expect(screen.getByText('132 chapters')).toBeTruthy();
  expect(screen.getByTestId(`adhkar-row-all-${first.id}`)).toBeTruthy();
});

it('a row shows the book number, English title, Arabic title in the lesson face, and how many adhkar', async () => {
  await render(<Book />);
  const row = within(screen.getByTestId(`adhkar-row-all-${first.id}`));
  expect(row.getByText('1')).toBeTruthy(); // its place in the book, not the hisnmuslim id
  expect(row.getByText(chapterTitleEn(first))).toBeTruthy();
  const ar = StyleSheet.flatten(row.getByText(first.titleAr).props.style);
  expect(ar.fontFamily).toBe('ScheherazadeNew');
  expect(ar.lineHeight).toBeGreaterThanOrEqual(Math.ceil(ar.fontSize * 2.04));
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
  const field = screen.getByLabelText('Search chapters');
  await fireEvent.changeText(field, 'sleep');
  expect(screen.queryByText('Favourites')).toBeNull();
  expect(screen.getByTestId('adhkar-row-all-28')).toBeTruthy();
  expect(screen.queryByTestId(`adhkar-row-all-${first.id}`)).toBeNull();
  await fireEvent.press(screen.getByLabelText('Clear the search'));
  expect(screen.getByLabelText('Search chapters').props.value).toBe('');
  expect(screen.getByText('Favourites')).toBeTruthy();
});

it('says so when no chapter matches', async () => {
  await render(<Book />);
  await fireEvent.changeText(screen.getByLabelText('Search chapters'), 'zzqx');
  expect(screen.getByText('No chapter matches.')).toBeTruthy();
  expect(screen.queryByTestId(/^adhkar-row-/)).toBeNull();
});

it('finds a chapter by its Arabic title typed without harakat', async () => {
  await render(<Book />);
  await fireEvent.changeText(screen.getByLabelText('Search chapters'), 'اذكار النوم');
  expect(screen.getByTestId('adhkar-row-all-28')).toBeTruthy();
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

it('taps on a row land while the search keyboard is up', async () => {
  await render(<Book />);
  expect(screen.getByTestId('large-title-scroll').props.keyboardShouldPersistTaps).toBe('handled');
});
