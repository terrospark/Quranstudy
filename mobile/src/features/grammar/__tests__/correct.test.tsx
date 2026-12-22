import { fireEvent, render, screen } from '@testing-library/react-native';
import { copy } from '../../../copy';
import { CHAPTERS } from '../chapters';
import { correctionFor, correctionsOf, STUDENT_WROTE } from '../correct';
import { CorrectPage } from '../CorrectPage';
import { lessonPages } from '../pages';
import { clipFor } from '../voice';

jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), success: jest.fn() } }));
jest.mock('../speak', () => ({ speak: jest.fn(), warm: jest.fn(), stopSpeaking: jest.fn() }));

const all = CHAPTERS.flatMap((c) => correctionsOf(c.id));

describe('the student’s lines', () => {
  it('makes a line from every question chosen by hand, and from no other', () => {
    expect(all.map((c) => c.id).sort()).toEqual(Object.keys(STUDENT_WROTE).sort());
  });

  it.each(all.map((c) => [c.id, c] as const))('%s has one wrong word, the right one to choose, and a line that can be heard', (id, c) => {
    expect(c.words[c.wrong]).toContain(STUDENT_WROTE[id]);
    expect(c.words.join(' ')).not.toBe(c.right);
    expect(c.words.map((w, i) => (i === c.wrong ? w.replace(STUDENT_WROTE[id], c.options[c.answer]) : w)).join(' ')).toBe(c.right);
    expect(c.options).not.toContain(STUDENT_WROTE[id]);
    expect(c.options.length).toBeGreaterThanOrEqual(2);
    expect(c.meant).not.toBe('');
    expect(clipFor(c.right)).not.toBeNull();
  });

  it('keeps the right word right when the options change places, and turns to another line', () => {
    const seen = new Set<string>();
    for (let visit = 0; visit < 6; visit++) {
      const c = correctionFor('b1-10', visit)!;
      expect(c.right).toContain(c.options[c.answer]);
      seen.add(c.id);
    }
    expect(seen.size).toBe(correctionsOf('b1-10').length);
    expect(correctionFor('g-02')).toBeNull();
  });

  it('comes after the line the Learner made, before the questions from older rungs', () => {
    const kinds = lessonPages('b1-10').map((p) => p.kind);
    expect(kinds.filter((k) => k === 'correct')).toHaveLength(1);
    expect(kinds.indexOf('correct')).toBeGreaterThan(kinds.lastIndexOf('example'));
    expect(kinds.indexOf('correct')).toBeLessThan(kinds.lastIndexOf('drill'));
  });
});

describe('CorrectPage', () => {
  const c = correctionsOf('b2-01')[0];

  it('says a right word is right, then takes the wrong one out and asks for another', async () => {
    await render(<CorrectPage correction={c} onNext={jest.fn()} />);
    expect(screen.getByTestId('correct-hint')).toHaveTextContent(copy.correctHint(c.meant));
    const fine = c.words.findIndex((_, i) => i !== c.wrong);
    await fireEvent.press(screen.getByTestId(`correct-word-${fine}`));
    expect(screen.getByTestId('correct-say')).toHaveTextContent(copy.correctWordFine);
    expect(screen.queryByTestId('correct-option-0')).toBeNull();
    await fireEvent.press(screen.getByTestId(`correct-word-${c.wrong}`));
    expect(screen.getByTestId('correct-say')).toHaveTextContent(copy.correctFix);
    expect(screen.getByTestId('correct-option-0')).toBeTruthy();
  });

  it('says a slip in words, and shows the answer to anyone who asks', async () => {
    const onNext = jest.fn();
    await render(<CorrectPage correction={c} onNext={onNext} />);
    const fine = c.words.findIndex((_, i) => i !== c.wrong);
    await fireEvent.press(screen.getByTestId(`correct-word-${fine}`));
    expect(screen.getByTestId(`correct-word-${fine}`).props.accessibilityLabel).toContain(copy.correctWordFine);
    await fireEvent.press(screen.getByTestId('correct-show'));
    expect(screen.getByTestId('correct-line')).toHaveTextContent(c.right);
    expect(screen.queryByTestId('correct-show')).toBeNull();
    await fireEvent.press(screen.getByTestId('correct-next'));
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('shows the line put right, with the reason and the way on, only after the right word', async () => {
    const onNext = jest.fn();
    await render(<CorrectPage correction={c} onNext={onNext} />);
    await fireEvent.press(screen.getByTestId(`correct-word-${c.wrong}`));
    const other = c.options.findIndex((_, i) => i !== c.answer);
    await fireEvent.press(screen.getByTestId(`correct-option-${other}`));
    expect(screen.getByTestId('correct-say')).toHaveTextContent(copy.teacherTryAnother);
    expect(screen.queryByTestId('correct-next')).toBeNull();
    // The wrong line is never offered to be heard.
    expect(screen.queryByTestId('correct-speak')).toBeNull();
    await fireEvent.press(screen.getByTestId(`correct-option-${c.answer}`));
    expect(screen.getByTestId('correct-line')).toHaveTextContent(c.right);
    expect(screen.getByTestId('correct-why')).toBeTruthy();
    expect(screen.getByTestId('correct-speak')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('correct-next'));
    expect(onNext).toHaveBeenCalledTimes(1);
  });
});
