import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';
import Search from '../../../../app/(tabs)/search/index';
import { useQuranSearch, useVerseByKey } from '../../../api/queries';
import { useInterfaceLanguage } from '../../../i18n/store';
import { useWelcome } from '../../../state/welcome';
import { latinWordsOn, wordsOn } from '../../../test-utils/spokenText';
import { useReaderSettings } from '../../reader/readerSettings';
import { SEARCH_WAIT_MS } from '../useSettledQuery';

type BarProps = {
  placeholder: string;
  onChangeText: (e: { nativeEvent: { text: string } }) => void;
  onSearchButtonPress: (e: { nativeEvent: { text: string } }) => void;
};
const mockBar: { props?: BarProps; setText: jest.Mock } = { setText: jest.fn() };
jest.mock('expo-router', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  const Title = ({ children }: { children: React.ReactNode }) => React.createElement(Text, null, children);
  const SearchBar = (props: BarProps & { ref?: React.Ref<unknown> }) => {
    React.useImperativeHandle(props.ref, () => ({ setText: mockBar.setText }));
    React.useLayoutEffect(() => {
      mockBar.props = props;
    });
    return React.createElement(Text, null, props.placeholder);
  };
  return { Stack: { Title, SearchBar }, useLocalSearchParams: () => ({}), router: { push: jest.fn(), navigate: jest.fn() } };
});
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined }));
jest.mock('../../../api/client', () => ({ api: jest.fn() }));
jest.mock('../../../api/supabase', () => ({ supabase: { auth: { getSession: jest.fn(), onAuthStateChange: jest.fn() } } }));
jest.mock('../../../ui/NowPlaying', () => ({ useTabContentInset: () => 0 }));
jest.mock('../../../api/queries', () => ({
  useChapters: () => ({ data: [{ id: 2, nameSimple: 'Al-Baqarah' }] }),
  useQuranSearch: jest.fn(),
  useVerseByKey: jest.fn(),
}));

const mockSearch = useQuranSearch as unknown as jest.Mock;
const mockVerse = useVerseByKey as unknown as jest.Mock;
const lastSent = () => mockSearch.mock.lastCall?.[0] as string;
const type = (text: string) => act(async () => mockBar.props?.onChangeText({ nativeEvent: { text } }));
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

beforeEach(() => {
  jest.useFakeTimers();
  mockBar.setText.mockClear();
  mockSearch.mockReset();
  mockVerse.mockReset();
  mockVerse.mockReturnValue({ data: undefined, isLoading: false, isError: false });
  // Answers at once, with a hit named after the query it was asked.
  mockSearch.mockImplementation((q: string) => ({
    isLoading: false,
    isError: false,
    data: q ? { pagination: { totalRecords: 3, nextPage: 2 }, result: { verses: [{ key: '2:255', name: `[${q}]` }] } } : undefined,
  }));
  useWelcome.setState({ done: true });
  useReaderSettings.setState({ translationId: 20 });
});
afterEach(() => {
  jest.useRealTimers();
  useInterfaceLanguage.setState({ account: null, byLearner: {} });
});

it('a failed search says so and can be tried again', async () => {
  const refetch = jest.fn();
  mockSearch.mockImplementation(() => ({ isLoading: false, isError: true, error: new Error('offline'), data: undefined, refetch }));
  await render(<Search />);
  await type('mercy');
  await wait(SEARCH_WAIT_MS);
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(refetch).toHaveBeenCalledTimes(1);
});

describe('the ayah of a result', () => {
  // Stand-in words, never typed Quran text: the search service's own Arabic must not be drawn.
  const word = (position: number, textUthmani: string, textImlaei: string, charType = 'word') => ({
    position, charType, location: `2:255:${position}`, textUthmani, textImlaei, codeV2: '', v2Page: 0, translation: null,
  });
  const verse = {
    verseKey: '2:255',
    words: [word(1, 'printed-one', 'other'), word(2, 'printed-two', 'mercy'), word(3, '9', 'mercy', 'end')],
    translations: [{ resourceId: 20, text: 'A translation' }],
  };
  const search = async () => {
    mockSearch.mockImplementation((q: string) => ({
      isLoading: false, isError: false,
      data: q ? { pagination: { totalRecords: 1, nextPage: null }, result: { verses: [{ key: '2:255', name: '', arabic: 'service-text' }] } } : undefined,
    }));
    await render(<Search />);
    await type('mercy');
    await wait(SEARCH_WAIT_MS);
  };

  it('is drawn from the Mushaf words, with the searched word framed', async () => {
    mockVerse.mockReturnValue({ data: verse, isLoading: false, isError: false });
    await search();
    expect(screen.getByTestId('mushaf-ayah-2:255')).toBeTruthy();
    expect(screen.getByText('printed-one')).toBeTruthy();
    expect(screen.getByLabelText(/^printed-two, /)).toBeTruthy();
    // Spoken as itself, with no frame named after it.
    expect(screen.queryByLabelText(/^printed-one, /)).toBeNull();
    expect(screen.queryByText('service-text')).toBeNull();
    expect(screen.getByText('A translation')).toBeTruthy();
  });

  it('shows that it is loading, never other Arabic', async () => {
    mockVerse.mockReturnValue({ data: undefined, isLoading: true, isError: false });
    await search();
    expect(screen.getByLabelText('Loading the ayah')).toBeTruthy();
    expect(screen.queryByText('service-text')).toBeNull();
  });

  it('offers a retry when the ayah comes without its words', async () => {
    mockVerse.mockReturnValue({ data: { ...verse, words: [] }, isLoading: false, isError: false, refetch: jest.fn() });
    await search();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.queryByText('service-text')).toBeNull();
    expect(screen.getByText('A translation')).toBeTruthy();
  });

  it('can be tried again when it fails, by touch and by screen reader', async () => {
    const refetch = jest.fn();
    mockVerse.mockReturnValue({ data: undefined, isLoading: false, isError: true, refetch });
    await search();
    expect(screen.queryByText('service-text')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalledTimes(1);
    await fireEvent(screen.getByRole('button', { name: /Al-Baqarah/ }), 'accessibilityAction', { nativeEvent: { actionName: 'retry' } });
    expect(refetch).toHaveBeenCalledTimes(2);
  });
});

describe('waiting for typing to stop', () => {
  it('sends one search after a short wait, not one for each letter', async () => {
    await render(<Search />);
    for (const text of ['m', 'me', 'mer', 'merc', 'mercy']) {
      await type(text);
      await wait(SEARCH_WAIT_MS - 100);
    }
    const early = mockSearch.mock.calls.map(([q]) => q as string).filter(Boolean);
    expect(early).toEqual([]);
    await wait(100);
    expect(lastSent()).toBe('mercy');
    expect(new Set(mockSearch.mock.calls.map(([q]) => q as string))).toEqual(new Set(['', 'mercy']));
  });

  it('never shows an older answer under a newer query', async () => {
    await render(<Search />);
    await type('mercy');
    await wait(SEARCH_WAIT_MS);
    expect(screen.getByText('[mercy]')).toBeTruthy();
    await type('light');
    expect(screen.queryByText('[mercy]')).toBeNull();
    expect(screen.getByLabelText('Searching Quran')).toBeTruthy();
    await wait(SEARCH_WAIT_MS);
    expect(screen.getByText('[light]')).toBeTruthy();
  });

  it('clears the results with the field, and a waiting search is dropped', async () => {
    await render(<Search />);
    await type('mercy');
    await wait(SEARCH_WAIT_MS);
    await type('mercy a');
    await type('');
    expect(screen.queryByText('[mercy]')).toBeNull();
    expect(screen.getByText('Mercy')).toBeTruthy(); // the suggestions are back
    await wait(SEARCH_WAIT_MS * 2);
    expect(lastSent()).toBe('');
  });

  it('sends at once on submit and on a suggestion', async () => {
    await render(<Search />);
    await type('mercy');
    await act(async () => mockBar.props?.onSearchButtonPress({ nativeEvent: { text: 'mercy' } }));
    expect(lastSent()).toBe('mercy');
    await type('');
    await fireEvent.press(screen.getByRole('button', { name: 'Search Light' }));
    expect(lastSent()).toBe('Light');
  });

  it('never writes to the field while the Learner types, so a word being composed is kept', async () => {
    await render(<Search />);
    for (const text of ['ر', 'رح', 'رحم', 'رحمة ']) await type(text);
    await wait(SEARCH_WAIT_MS);
    expect(lastSent()).toBe('رحمة');
    expect(mockBar.setText).not.toHaveBeenCalled();
  });
});

describe('in the interface language', () => {
  it('leaves no Latin letters in Arabic but surah names, before, during and after a search', async () => {
    useInterfaceLanguage.setState({ account: 'ar', byLearner: {} });
    mockSearch.mockImplementation((q: string) => ({ isLoading: false, isError: false, data: q ? { pagination: { totalRecords: 3, nextPage: 2 }, result: { verses: [{ key: '2:255', name: '' }] } } : undefined }));
    await render(<Search />);
    expect(latinWordsOn(screen.toJSON())).toEqual([]);
    await type('2:255');
    expect(latinWordsOn(screen.toJSON(), ['Al-Baqarah'])).toEqual([]);
    await wait(SEARCH_WAIT_MS);
    expect(wordsOn(screen.toJSON())).toContain('3 نتائج مرتبة');
    expect(latinWordsOn(screen.toJSON(), ['Al-Baqarah'])).toEqual([]);
  });

  it('searches for the Arabic word in Arabic', async () => {
    useInterfaceLanguage.setState({ account: 'ar', byLearner: {} });
    await render(<Search />);
    await fireEvent.press(screen.getByText('رحمة'));
    expect(lastSent()).toBe('رحمة');
  });

  it.each([
    [115, 'Rahama'],
    [20, 'Mercy'],
  ])('sends a Hausa suggestion in the language of translation %i', async (translationId, term) => {
    useInterfaceLanguage.setState({ account: 'ha', byLearner: {} });
    useReaderSettings.setState({ translationId });
    await render(<Search />);
    await fireEvent.press(screen.getByText('Rahama'));
    expect(lastSent()).toBe(term);
  });
});

describe('the search box on Android', () => {
  const os = Platform.OS;
  beforeEach(() => Object.defineProperty(Platform, 'OS', { configurable: true, get: () => 'android' }));
  afterEach(() => Object.defineProperty(Platform, 'OS', { configurable: true, value: os, writable: true }));

  it('is always on the page, searches what is typed and can be cleared', async () => {
    await render(<Search />);
    await fireEvent.changeText(screen.getByTestId('search-field'), 'mercy');
    await wait(SEARCH_WAIT_MS);
    expect(lastSent()).toBe('mercy');
    expect(screen.getByTestId('search-field').props.value).toBe('mercy');
    await fireEvent.press(screen.getByRole('button', { name: 'Clear the search' }));
    expect(screen.getByTestId('search-field').props.value).toBe('');
  });

  it('searches at once from the keyboard', async () => {
    await render(<Search />);
    await fireEvent.changeText(screen.getByTestId('search-field'), 'mercy');
    await fireEvent(screen.getByTestId('search-field'), 'submitEditing', { nativeEvent: { text: 'mercy' } });
    expect(lastSent()).toBe('mercy');
  });
});
