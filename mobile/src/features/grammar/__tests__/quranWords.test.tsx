import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { QURAN_WORDS, quranWordsOf, recallOf, verseKeyOf } from '../quranWords';
import { QuranWordsPage } from '../QuranWordsPage';
import { lessonPages, withAgain } from '../pages';
import { ROUTE } from '../route';

const mockQuery = jest.fn();
const mockPlay = jest.fn();
jest.mock('../../../haptics', () => ({ haptics: { success: jest.fn(), select: jest.fn() } }));
jest.mock('../../../api/queries', () => ({ ...jest.requireActual('../../../api/queries'), useVerseByKey: (key: string) => mockQuery(key) }));
jest.mock('../../../audio/player', () => ({ usePlayer: { getState: () => ({ playWord: mockPlay }) } }));
// The Mushaf drawing has its own tests; here each word is a button with its place.
jest.mock('../../teacher/MushafAyah', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    MushafAyah: ({ verse, onWordPress, speakGloss }: any) =>
      verse.words.map((w: any) => (
        <Pressable key={w.location} testID={`w-${w.location}`} accessibilityHint={speakGloss === false ? undefined : w.translation.text} onPress={() => onWordPress(w)}>
          <Text>{w.location}</Text>
        </Pressable>
      )),
  };
});

const refetch = jest.fn();
const verseFor = (key: string) => ({
  verseKey: key,
  words: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((p) => ({
    position: p,
    charType: 'word',
    location: `${key}:${p}`,
    translation: { text: `gloss ${key}:${p}` },
    audioUrl: `https://audio/${key}:${p}.mp3`,
  })),
  translations: [],
});

beforeEach(() => {
  jest.clearAllMocks();
  mockQuery.mockImplementation((key: string) => ({ data: verseFor(key), isError: false, refetch }));
});

describe('the frequent words of the Quran', () => {
  const all = Object.values(QURAN_WORDS).flat();

  it('are a hundred different places, one or two a rung, in the order of the ladder', () => {
    expect(all).toHaveLength(100);
    expect(new Set(all).size).toBe(100);
    for (const l of all) expect(l).toMatch(/^([1-9]|[1-9]\d|10\d|11[0-4]):[1-9]\d{0,2}:[1-9]\d?$/);
    for (const list of Object.values(QURAN_WORDS)) expect([1, 2]).toContain(list.length);
    const order = ROUTE.map((w) => w.id).filter((id) => quranWordsOf(id).length > 0);
    expect(Object.keys(QURAN_WORDS)).toEqual(order);
  });

  it('are references only: no Arabic letter is ever typed in the file', () => {
    expect(readFileSync(join(__dirname, '..', 'quranWords.ts'), 'utf8')).not.toMatch(/[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/);
  });

  it('are each asked again on a later rung, never on their own page', () => {
    const rungs = Object.keys(QURAN_WORDS);
    const asked = new Set(rungs.flatMap((id) => recallOf(id)));
    expect(all.filter((l) => !asked.has(l))).toEqual([...quranWordsOf(rungs[rungs.length - 1])]);
    for (const id of rungs) {
      expect(recallOf(id).length).toBeLessThanOrEqual(3);
      expect(recallOf(id).filter((l) => quranWordsOf(id).includes(l))).toEqual([]);
    }
    expect(recallOf(rungs[0])).toEqual([]);
    expect(recallOf('g-01')).toEqual([]);
  });

  it('stand before the ayah, after every question, also when missed ones are asked once more', () => {
    const pages = lessonPages('b1-02');
    const missed = pages.flatMap((p) => (p.kind === 'drill' ? [p.drill.id] : [])).slice(0, 1);
    for (const list of [pages, withAgain(pages, missed)]) {
      const kinds = list.map((p) => p.kind);
      expect(kinds.slice(-3)).toEqual(['quranWords', 'ayah', 'finish']);
      expect(kinds.lastIndexOf('drill')).toBeLessThan(kinds.indexOf('quranWords'));
    }
    expect(lessonPages('g-08').map((p) => p.kind)).not.toContain('quranWords');
  });
});

describe('QuranWordsPage', () => {
  const [mine] = quranWordsOf('b1-02');
  const [older] = recallOf('b1-02');

  it('shows the new word with its meaning, and keeps back the meaning of an older one until asked', async () => {
    await render(<QuranWordsPage waypointId="b1-02" />);
    expect(screen.getByTestId(`quran-word-meaning-${mine}`)).toHaveTextContent(`gloss ${mine}`);
    expect(screen.queryByTestId(`quran-word-meaning-${older}`)).toBeNull();
    // Nor may a screen reader say it before it is asked for.
    expect(screen.getByTestId(`w-${older}`).props.accessibilityHint).toBeUndefined();
    expect(screen.getByTestId(`w-${mine}`).props.accessibilityHint).toBe(`gloss ${mine}`);
    await fireEvent.press(screen.getByTestId(`quran-word-show-${older}`));
    expect(screen.getByTestId(`quran-word-meaning-${older}`)).toHaveTextContent(`gloss ${older}`);
    expect(mockPlay).toHaveBeenCalledWith(`https://audio/${older}.mp3`);
    expect(verseKeyOf(older)).toBe(older.split(':').slice(0, 2).join(':'));
  });

  it('shows loading, then an error with a way to try again, and never other text', async () => {
    mockQuery.mockReturnValue({ data: undefined, isError: false, refetch });
    const view = await render(<QuranWordsPage waypointId="b1-02" />);
    expect(screen.getByTestId(`quran-word-loading-${mine}`)).toBeTruthy();
    mockQuery.mockReturnValue({ data: undefined, isError: true, refetch });
    await view.rerender(<QuranWordsPage waypointId="b1-02" />);
    await fireEvent.press(screen.getByTestId(`quran-word-retry-${mine}`));
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId(`quran-word-show-${older}`)).toBeNull();
  });
});
