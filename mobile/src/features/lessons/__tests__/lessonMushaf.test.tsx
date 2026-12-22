import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ApplyStep } from '../../../api/quranLessons';
import { copy } from '../../../copy';
import { page1Verses } from '../../../test-utils/page1';
import { AR } from '../../grammar/arabicFace';
import { LessonAyah, LessonAyahWord, LessonWords, phrasesOf } from '../LessonMushaf';

const mockQuery = jest.fn();
const mockPlayWord = jest.fn();
jest.mock('../../../api/queries', () => ({ ...jest.requireActual('../../../api/queries'), useVerseByKey: (key: string) => mockQuery(key) }));
jest.mock('../../../audio/player', () => ({ usePlayer: { getState: () => ({ playWord: mockPlayWord }) } }));
jest.mock('../../reader/studyGlyph', () => ({ useStudyGlyph: () => undefined }));

const verses = page1Verses.map((v) => ({
  ...v,
  words: v.words.map((w) => ({ ...w, audioUrl: `audio/${w.location}.mp3` })),
  translations: [{ text: `QF translation of ${v.verseKey}<sup foot_note="7">1</sup>`, resourceName: 'QF resource' }],
}));
const text = (location: string) => verses.flatMap((v) => v.words).find((w) => w.location === location)!.textUthmani!;
const refetch = jest.fn();
const loaded = (key: string) => ({ data: verses.find((v) => v.verseKey === key), isError: false, refetch });

const apply = {
  chapter: 1,
  verse: 2,
  verseKey: '1:2',
  caption: 'Al-Fātiḥah 1:2',
  translation: 'typed translation',
  words: [
    { arabic: 'typed 1', gloss: 'typed gloss 1', known: true, root: 'ح م د' },
    { arabic: 'typed 2', gloss: 'typed gloss 2', known: false },
  ],
} as ApplyStep;

beforeEach(() => {
  jest.clearAllMocks();
  mockQuery.mockImplementation(loaded);
});

describe('phrasesOf', () => {
  it('keeps neighbouring places of one ayah together, in the order the lesson gives them', () => {
    expect(phrasesOf(['1:1:1', '1:1:2', '1:2:1', '1:1:3'])).toEqual([
      { verseKey: '1:1', places: ['1:1:1', '1:1:2'] },
      { verseKey: '1:2', places: ['1:2:1'] },
      { verseKey: '1:1', places: ['1:1:3'] },
    ]);
    expect(phrasesOf([])).toEqual([]);
  });
});

describe('LessonWords', () => {
  it('draws only the named words of the ayah, from the Mushaf, and a tapped word says itself', async () => {
    await render(<LessonWords places={['1:1:1', '1:1:2']} typed="typed word" size={44} />);
    expect(screen.getAllByRole('button')).toHaveLength(2);
    expect(screen.queryByText(/typed/)).toBeNull();
    expect(screen.queryByTestId('lesson-gap')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: text('1:1:2') }));
    expect(mockPlayWord).toHaveBeenCalledWith('audio/1:1:2.mp3');
  });

  it('keeps the gap a question asks about beside the Mushaf words', async () => {
    await render(<LessonWords places={['1:1:1']} typed="typed ____" size={38} />);
    expect(screen.getByTestId('lesson-gap')).toBeTruthy();
    expect(screen.queryByText(/typed/)).toBeNull();
  });

  it('writes bare letters in the lesson face, never a Quran face', async () => {
    await render(<LessonWords typed="ح م د" size={38} />);
    expect(StyleSheet.flatten(screen.getByText('ح م د').props.style).fontFamily).toBe(AR);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('draws nothing when there is nothing to draw', async () => {
    await render(<LessonWords size={30} />);
    expect(screen.toJSON()).toBeNull();
  });

  it('waits for the ayah, and never stands typed text in for it', async () => {
    mockQuery.mockReturnValue({ data: undefined, isError: false, refetch });
    await render(<LessonWords places={['1:1:1']} typed="typed word" size={44} />);
    expect(screen.getByTestId('lesson-words-1:1:1-loading')).toBeTruthy();
    expect(screen.queryByText(/typed/)).toBeNull();
  });

  it.each([
    ['the ayah failed to load', () => ({ data: undefined, isError: true, refetch }), '1:1:1'],
    ['the ayah lacks that word', () => loaded('1:1'), '1:1:40'],
  ])('says so and offers another try when %s', async (_why, answer, place) => {
    mockQuery.mockImplementation(answer);
    await render(<LessonWords places={[place]} typed="typed word" size={44} />);
    expect(screen.getByText(copy.quranWordFailed)).toBeTruthy();
    expect(screen.queryByText(/typed/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: copy.retry }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});

describe('LessonAyah', () => {
  it("shows the whole ayah with Quran Foundation's translation, its footnote marks taken out", async () => {
    await render(<LessonAyah apply={apply} selected={null} onSelect={jest.fn()} />);
    expect(screen.getAllByRole('button')).toHaveLength(4);
    expect(screen.getByTestId('lesson-ayah-meaning')).toHaveTextContent('QF translation of 1:2');
    expect(screen.getByText('QF resource')).toBeTruthy();
    expect(screen.queryByText(/typed/)).toBeNull();
  });

  it('says which words the lesson taught, and a tapped word is heard and chosen', async () => {
    const onSelect = jest.fn();
    await render(<LessonAyah apply={apply} selected={1} onSelect={onSelect} />);
    expect(screen.getByRole('button', { name: `${text('1:2:1')}, ${copy.lessonLearnedHere}` })).toBeTruthy();
    expect(screen.getByRole('button', { name: text('1:2:2') }).props.accessibilityState).toMatchObject({ selected: true });
    await fireEvent.press(screen.getByRole('button', { name: text('1:2:3') }));
    expect(onSelect).toHaveBeenCalledWith(2);
    expect(mockPlayWord).toHaveBeenCalledWith('audio/1:2:3.mp3');
  });

  it('offers another try when the ayah does not load', async () => {
    mockQuery.mockReturnValue({ data: undefined, isError: true, refetch });
    await render(<LessonAyah apply={apply} selected={null} onSelect={jest.fn()} />);
    await fireEvent.press(screen.getByTestId('lesson-ayah-retry'));
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/typed/)).toBeNull();
  });
});

describe('LessonAyahWord', () => {
  it("gives Quran Foundation's meaning, the root and whether the lesson taught it", async () => {
    await render(<LessonAyahWord apply={apply} index={0} />);
    expect(screen.getByText('All praises and thanks')).toBeTruthy();
    expect(screen.getByText(copy.lessonLearnedHere)).toBeTruthy();
    expect(screen.getByText('ح م د')).toBeTruthy();
    expect(screen.queryByText(/typed/)).toBeNull();
  });

  it('calls a word the lesson did not list a preview', async () => {
    await render(<LessonAyahWord apply={apply} index={3} />);
    expect(screen.getByText('of the universe')).toBeTruthy();
    expect(screen.getByText(copy.lessonPreviewWord)).toBeTruthy();
    expect(screen.queryByText(copy.lessonRoot)).toBeNull();
  });
});
