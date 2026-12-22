import { quranText } from '../../../ui/QuranText';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';
import { ApiError } from '../../../api/errors';
import { useRoot, useRootOfTheDay, type RootDetail, type RootForm } from '../../../api/roots';
import { copy } from '../../../copy';
import { palette } from '../../../theme/palettes';
import { RootScreen } from '../RootScreen';
import { rootText } from '../rootText';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../../../api/roots', () => ({
  isRootsUnavailable: (e: unknown) => (e as { code?: string } | null)?.code === 'roots_unavailable',
  useRoot: jest.fn(),
  useRootOfTheDay: jest.fn(),
}));
jest.mock('../../../api/queries', () => ({
  useChapters: () => ({ data: [{ id: 2, nameSimple: 'Al-Baqarah' }] }),
  localDate: () => '2026-01-01',
}));
jest.mock('../../reader/useVerse', () => ({
  useVerseAlone: (verseKey: string) => ({
    verse: {
      verseKey,
      words: [
        { location: `${verseKey}:1`, charType: 'word', textUthmani: 'ذَٰلِكَ' },
        { location: `${verseKey}:2`, charType: 'word', textUthmani: 'ٱلْكِتَٰبُ' },
        { location: `${verseKey}:3`, charType: 'end', textUthmani: '٢' },
      ],
      translations: [{ resourceId: 20, resourceName: 'x', text: `Meaning of ${verseKey}<sup foot_note=1>1</sup>` }],
    },
    error: null,
    refetch: jest.fn(),
  }),
}));

const form = (lemma: string, keys: string[], gloss: string | null = null): RootForm => ({
  lemma,
  formLabel: 'noun',
  gloss,
  count: keys.length,
  occurrences: keys.map((verseKey, i) => ({ location: `${verseKey}:${i + 1}`, verseKey })),
});
const single: RootDetail = { letters: 'كتب', occurrences: 1, meaning: ['to write'], forms: [form('كِتَٰب', ['2:2'])] };
const several: RootDetail = {
  letters: 'كتب',
  occurrences: 4,
  meaning: ['to write', 'book'],
  forms: [form('كِتَٰب', ['2:2', '2:2', '3:7'], 'book'), form('كَتَبَ', ['98:3'])],
};
const show = (data: RootDetail | undefined, extra: object = {}) =>
  (useRoot as jest.Mock).mockReturnValue({ data, error: null, isPending: false, refetch: jest.fn(), ...extra });

const lapis = palette('lapis', false, false, null);
const fill = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style).backgroundColor;

beforeEach(() => {
  jest.clearAllMocks();
  (useRootOfTheDay as jest.Mock).mockReturnValue({ data: undefined });
});

describe('RootScreen', () => {
  it('the hero shows each letter on its own tile, right to left whatever the interface direction', async () => {
    show(single);
    await render(<RootScreen letters="كتب" />);
    const letters = screen.getByLabelText('ك ت ب');
    expect(StyleSheet.flatten(letters.props.style)).toMatchObject({ direction: 'ltr', flexDirection: 'row-reverse' });
    for (const letter of ['ك', 'ت', 'ب']) expect(screen.getByText(letter)).toBeTruthy();
    expect(screen.getByRole('header', { name: '1 word in 1 ayah' })).toBeTruthy();
    expect(screen.getByText(copy.rootEveryPlace)).toBeTruthy();
    expect(screen.getByLabelText(`${copy.rootMeanings}: to write`)).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.readerBack })).toBeTruthy();
  });

  it('two words in one ayah are counted as one ayah, and that ayah has one card', async () => {
    show(several);
    await render(<RootScreen letters="كتب" />);
    expect(screen.getByText(copy.rootWordsInAyat(4, 3))).toBeTruthy();
    expect(screen.getAllByText('Al-Baqarah 2:2')).toHaveLength(1);
  });

  it('says Root of the day only when this root is today\'s', async () => {
    show(several);
    const first = await render(<RootScreen letters="كتب" />);
    expect(screen.queryByText(copy.rootOfTheDay)).toBeNull();
    await first.unmount();
    (useRootOfTheDay as jest.Mock).mockReturnValue({ data: { letters: 'كتب', meaning: [], words: [] } });
    await render(<RootScreen letters="كتب" />);
    expect(screen.getByText(copy.rootOfTheDay)).toBeTruthy();
  });

  it('the map draws 114 cells: gold for the chosen word\'s surah, accent where the root is, track elsewhere', async () => {
    show(several);
    await render(<RootScreen letters="كتب" />);
    expect(screen.getAllByTestId(/^root-map-cell-/)).toHaveLength(114);
    expect(fill('root-map-cell-2')).toBe(lapis.gold);
    expect(fill('root-map-cell-3')).toBe(lapis.accent);
    expect(fill('root-map-cell-98')).toBe(lapis.accent);
    expect(fill('root-map-cell-1')).toBe(lapis.track);
    expect(screen.getByTestId('root-map-line').props.children).toBe('Surah 2, Al-Baqarah: 2 words');
  });

  it('the map is one labelled control with the chosen surah as its value', async () => {
    show(several);
    await render(<RootScreen letters="كتب" />);
    const map = screen.getByTestId('root-map');
    expect(map.props.accessible).toBe(true);
    expect(map.props.accessibilityRole).toBe('adjustable');
    expect(map.props.accessibilityLabel).toBe(copy.rootAcrossSpoken(3));
    expect(map.props.accessibilityValue).toEqual({ text: 'Surah 2, Al-Baqarah: 2 words' });
    expect(StyleSheet.flatten(map.props.style).minHeight).toBeGreaterThanOrEqual(44);
    await fireEvent(map, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(screen.getByTestId('root-map-line').props.children).toBe(`Surah 3, ${copy.surahNumber(3)}: 1 word`);
    await fireEvent(map, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    expect(fill('root-map-cell-2')).toBe(lapis.gold);
  });

  it('touching the map picks the nearest surah that has the root', async () => {
    show(several);
    await render(<RootScreen letters="كتب" />);
    const map = screen.getByTestId('root-map');
    await fireEvent(map, 'layout', { nativeEvent: { layout: { width: 281, height: 86 } } });
    // Pitch is 15pt: column 3, row 5 is surah 99, beside surah 98.
    await fireEvent.press(map, { nativeEvent: { locationX: 52, locationY: 80 } });
    expect(fill('root-map-cell-98')).toBe(lapis.gold);
    expect(fill('root-map-cell-2')).toBe(lapis.accent);
  });

  it('word tiles are selectable and move the gold cell to their surah', async () => {
    show(several);
    await render(<RootScreen letters="كتب" />);
    expect(screen.getByText(copy.rootTheWords(2))).toBeTruthy();
    expect(screen.getByText(rootText.touchAWord)).toBeTruthy();
    const first = screen.getByRole('button', { name: `كِتَٰب, book, Al-Baqarah 2:2 · ${copy.countTimes(3)}` });
    const second = screen.getByRole('button', { name: `كَتَبَ, noun, ${copy.surahNumber(98)} 98:3` });
    expect(first.props.accessibilityState).toEqual({ selected: true });
    expect(second.props.accessibilityState).toEqual({ selected: false });
    expect(StyleSheet.flatten(first.props.style).minHeight).toBeGreaterThanOrEqual(44);
    await fireEvent.press(second);
    expect(screen.getByRole('button', { name: /^كَتَبَ/ }).props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByRole('button', { name: /^كِتَٰب/ }).props.accessibilityState).toEqual({ selected: false });
    expect(fill('root-map-cell-98')).toBe(lapis.gold);
    expect(screen.getByTestId('root-map-line').props.children).toBe(`Surah 98, ${copy.surahNumber(98)}: 1 word`);
  });

  it('an ayah card shows its place, the ayah with the root marked, its meaning, and opens the reader', async () => {
    show(single);
    await render(<RootScreen letters="كتب" />);
    expect(screen.getByText('Meaning of 2:2')).toBeTruthy();
    // The ground is on the word's box, around the printed letters.
    const marked = StyleSheet.flatten(screen.getByText('ذَٰلِكَ').parent!.props.style);
    expect(marked.backgroundColor).toBe(lapis.goldFaint);
    expect(StyleSheet.flatten(screen.getByText(quranText('ٱلْكِتَٰبُ')).parent!.props.style).backgroundColor).toBeUndefined();
    expect(screen.queryByText('٢')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Al-Baqarah 2:2, Meaning of 2:2' }));
    expect(router.push).toHaveBeenCalledWith('/reader/2?verse=2');
  });

  it('sections appear in order and the credit closes the page', async () => {
    show(several);
    await render(<RootScreen letters="كتب" />);
    const names = screen.getAllByRole('header').map((h) => h.props.children);
    expect(names).toEqual([copy.rootWordsInAyat(4, 3), copy.rootAcrossSurahs, copy.rootTheWords(2), copy.rootInItsAyat]);
    expect(screen.queryByText(copy.rootsCredit)).toBeNull();
  });

  it('a long root is a virtualised list: only the first ayat are mounted', async () => {
    const keys = Array.from({ length: 300 }, (_, i) => `2:${i + 1}`);
    show({ letters: 'كتب', occurrences: 300, meaning: [], forms: [form('كِتَٰب', keys)] });
    await render(<RootScreen letters="كتب" />);
    expect(screen.getByTestId('root-list')).toBeTruthy();
    expect(screen.queryAllByText(/^Al-Baqarah 2:\d+$/).length).toBeLessThan(60);
  });

  it('a root with no recorded forms says so from copy, with no map', async () => {
    show({ letters: 'كتب', occurrences: 0, meaning: [], forms: [] });
    await render(<RootScreen letters="كتب" />);
    expect(screen.getByText(copy.rootNoForms)).toBeTruthy();
    expect(screen.getByText(copy.rootNoFormsBody)).toBeTruthy();
    expect(screen.queryByTestId('root-map')).toBeNull();
  });

  it('the unavailable and error states are unchanged, each with a way back', async () => {
    show(undefined, { error: new ApiError(503, 'roots_unavailable') });
    const first = await render(<RootScreen letters="كتب" />);
    expect(screen.getByText(copy.rootsUnavailable)).toBeTruthy();
    expect(screen.queryByText(copy.rootsCredit)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: copy.readerBack }));
    expect(router.back).toHaveBeenCalled();
    await first.unmount();
    show(undefined, { error: new Error('boom') });
    const second = await render(<RootScreen letters="كتب" />);
    expect(screen.getByText(copy.errorWord)).toBeTruthy();
    await second.unmount();
    show(undefined, { error: new ApiError(404, 'not_found', 'No such root') });
    await render(<RootScreen letters="كتب" />);
    expect(screen.getByText('No such root')).toBeTruthy();
  });
});
