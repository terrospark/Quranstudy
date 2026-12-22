import { fireEvent, render, screen } from '@testing-library/react-native';
import { AyahPage, wordsToFind } from '../AyahPage';
import { copy } from '../../../copy';

const mockQuery = jest.fn();
const mockPlay = jest.fn();
jest.mock('../../../haptics', () => ({ haptics: { success: jest.fn(), select: jest.fn() } }));
jest.mock('../../../api/queries', () => ({ ...jest.requireActual('../../../api/queries'), useVerseByKey: () => mockQuery() }));
jest.mock('../../../audio/player', () => ({ usePlayer: { getState: () => ({ playWord: mockPlay }) } }));
// The Mushaf drawing has its own tests; here each word is a button with its place.
jest.mock('../../teacher/MushafAyah', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    MushafAyah: ({ verse, frames, onWordPress }: any) =>
      verse.words.map((w: any) => (
        <Pressable key={w.location} testID={`w-${w.position}`} accessibilityState={{ selected: frames[w.location] === 'marked' }} onPress={() => onWordPress(w)}>
          <Text>{w.location}</Text>
        </Pressable>
      )),
  };
});

const word = (position: number, charType = 'word') => ({
  position,
  charType,
  location: `1:1:${position}`,
  textUthmani: `word ${position}`,
  translation: { text: `gloss ${position}` },
  audioUrl: `https://audio/${position}.mp3`,
});
const verse = {
  verseKey: '1:1',
  words: [word(1), word(2), word(3), word(4, 'end')],
  translations: [{ resourceId: 20, text: 'A meaning<sup foot_note="1">1</sup> here', resourceName: 'Saheeh International' }],
};
const ayah = { verseKey: '1:1', words: [1, 3], find: 'the two words' };
const refetch = jest.fn();
const loaded = (data: unknown) => mockQuery.mockReturnValue({ data, isError: false, refetch });

beforeEach(() => jest.clearAllMocks());

describe('AyahPage', () => {
  it('asks for every word that answers it, then shows the translation with its source', async () => {
    loaded(verse);
    const onNext = jest.fn();
    await render(<AyahPage ayah={ayah} onNext={onNext} />);
    expect(screen.getByTestId('ayah-find')).toHaveTextContent(copy.rungAyahFind('the two words'));
    await fireEvent.press(screen.getByTestId('w-1'));
    expect(screen.queryByTestId('ayah-found')).toBeNull();
    await fireEvent.press(screen.getByTestId('w-3'));
    expect(screen.getByTestId('ayah-meaning')).toHaveTextContent('A meaning here');
    expect(screen.getByText('Saheeh International')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('ayah-next'));
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('tells what another word means and plays it, without marking it or calling it wrong', async () => {
    loaded(verse);
    await render(<AyahPage ayah={ayah} onNext={jest.fn()} />);
    await fireEvent.press(screen.getByTestId('w-2'));
    expect(screen.getByTestId('ayah-word')).toHaveTextContent(copy.rungAyahWord('gloss 2'));
    expect(mockPlay).toHaveBeenCalledWith('https://audio/2.mp3');
    expect(screen.getByTestId('w-2').props.accessibilityState).toMatchObject({ selected: false });
    expect(screen.queryByTestId('ayah-found')).toBeNull();
  });

  it('shows a loading state, then an error with a way to try again, and never other text', async () => {
    mockQuery.mockReturnValue({ data: undefined, isError: false, refetch });
    const view = await render(<AyahPage ayah={ayah} onNext={jest.fn()} />);
    expect(screen.getByTestId('ayah-loading')).toBeTruthy();
    mockQuery.mockReturnValue({ data: undefined, isError: true, refetch });
    await view.rerender(<AyahPage ayah={ayah} onNext={jest.fn()} />);
    await fireEvent.press(screen.getByTestId('ayah-retry'));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('refuses an ayah that came back without the words it needs, or with only the end marker there', async () => {
    expect(wordsToFind({ ...ayah, words: [1, 9] }, verse as never)).toBeNull();
    expect(wordsToFind({ ...ayah, words: [4] }, verse as never)).toBeNull();
    loaded({ ...verse, words: verse.words.slice(0, 2) });
    await render(<AyahPage ayah={ayah} onNext={jest.fn()} />);
    expect(screen.getByTestId('ayah-failed')).toBeTruthy();
  });
});
