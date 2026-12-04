import { fireEvent, render, screen } from '@testing-library/react-native';
import { copy } from '../../../copy';
import { HiddenWords } from '../HiddenWords';
import { initialTestState, testReducer, untested, type TestState } from '../hifzTest';
import type { RecitePassage } from '../../recite/useRecitePassage';

const texts = ['بِسْمِ', 'ٱللَّهِ', 'ٱلرَّحْمَـٰنِ', 'ٱلرَّحِيمِ'];
const passage: RecitePassage = {
  chapter: 1,
  surahName: 'Al-Fatihah',
  from: 1,
  to: 1,
  ayat: [{ verseKey: '1:1', number: 1, words: texts.map((text, i) => ({ text, key: `1:1:${i + 1}`, audioUrl: null })) }],
};
const fresh = (): TestState => initialTestState(passage, 'word');
const show = async (state: TestState, onPressWord = jest.fn(), pressHiddenToStart = false) => {
  await render(<HiddenWords state={state} untested={untested(state)} onPressWord={onPressWord} pressHiddenToStart={pressHiddenToStart} />);
  return onPressWord;
};

describe('HiddenWords', () => {
  it('hidden words render no Arabic', async () => {
    await show(fresh());
    texts.forEach((t) => expect(screen.queryByText(t)).toBeNull());
    expect(screen.getByLabelText(copy.hifzTestHiddenWord(1))).toBeTruthy();
    expect(screen.getByLabelText(copy.hifzTestHiddenWord(4))).toBeTruthy();
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/[؀-ۿ]/);
  });

  it('a faint word renders the exact API text', async () => {
    await show(testReducer(fresh(), { type: 'hint' }));
    const word = screen.getByText(texts[0]);
    expect(word.props.children).toBe(texts[0]);
    expect(JSON.stringify(word.props.style)).toContain('0.3');
    expect(screen.queryByText(texts[1])).toBeNull();
  });

  it('pressing a revealed word calls onPressWord with its index', async () => {
    const s = testReducer(testReducer(fresh(), { type: 'reveal' }), { type: 'reveal' });
    const onPress = await show(s);
    await fireEvent.press(screen.getByText(texts[1]));
    expect(onPress).toHaveBeenCalledWith(1);
  });

  it('pressing a hidden word does nothing unless pressHiddenToStart', async () => {
    const off = await show(fresh());
    await fireEvent.press(screen.getByLabelText(copy.hifzTestHiddenWord(3)));
    expect(off).not.toHaveBeenCalled();
  });

  it('pressing a hidden word starts from it when pressHiddenToStart', async () => {
    const on = await show(fresh(), jest.fn(), true);
    await fireEvent.press(screen.getByLabelText(copy.hifzTestHiddenWord(3)));
    expect(on).toHaveBeenCalledWith(2);
  });

  it('words before the start point are plain text and cannot be pressed', async () => {
    const s = testReducer(fresh(), { type: 'startFrom', index: 2 });
    const onPress = await show(s);
    await fireEvent.press(screen.getByText(texts[0]));
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByText(texts[1])).toBeTruthy();
  });

  it('missed words announce "missed"', async () => {
    const s = testReducer(fresh(), { type: 'dontKnow' });
    await show(s);
    expect(screen.getByLabelText(copy.hifzTestMissedWord(texts[0]))).toBeTruthy();
  });

  it('a word shown after a hint is marked as helped', async () => {
    const s = testReducer(testReducer(fresh(), { type: 'hint' }), { type: 'reveal' });
    await show(s);
    expect(screen.getByLabelText(`${texts[0]}, ${copy.reciteHelpedWord}`)).toBeTruthy();
  });

  it('numbers each ayah in its own card', async () => {
    await show(fresh());
    expect(screen.getByTestId('hifz-test-ayah-1')).toBeTruthy();
    expect(screen.getByTestId('hifz-test-ayah-number-1', { includeHiddenElements: true })).toBeTruthy();
  });
});
