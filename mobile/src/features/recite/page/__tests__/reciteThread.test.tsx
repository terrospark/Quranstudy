import { fireEvent, render, screen } from '@testing-library/react-native';
import { marksOf } from '../../reciteMarks';
import type { ReciteWord, ReciteWordState } from '../../useReciteSession';
import { ReciteThread } from '../ReciteThread';

const w = (ayah: number, text: string, state: ReciteWordState = 'said', extra: Partial<ReciteWord> = {}): ReciteWord => ({
  key: `${ayah}:${text}`,
  text,
  ayah,
  state,
  slipped: false,
  paused: false,
  corrected: false,
  ...extra,
});

/** Like the prototype's run: a pause, a slip, a peek and a word said for the learner over three ayat. */
const words = [
  w(8, 'وَمِنَ'),
  w(8, 'ٱلنَّاسِ', 'said', { paused: true }),
  w(8, 'مَن'),
  w(9, 'يُخَٰدِعُونَ', 'said', { slipped: true }),
  w(9, 'ٱللَّهَ', 'helped'),
  w(10, 'فِى'),
  w(10, 'قُلُوبِهِم', 'helped', { corrected: true }),
];

const base = { words, marks: marksOf(words), width: 300, rule: '#8B6926', accent: '#0E7C66', ink: '#1A140E', drawIn: true, reduced: false };

it('draws one bead per ayah, numbered in Arabic', async () => {
  await render(<ReciteThread {...base} />);
  expect(screen.getByText('٨')).toBeTruthy();
  expect(screen.getByText('٩')).toBeTruthy();
  expect(screen.getByText('١٠')).toBeTruthy();
});

it('each mark is a button that shows its word on the page', async () => {
  const onFocus = jest.fn();
  await render(<ReciteThread {...base} onFocus={onFocus} />);
  expect(screen.getAllByRole('button')).toHaveLength(4);
  await fireEvent.press(screen.getByRole('button', { name: 'You paused before ٱلنَّاسِ' }));
  expect(onFocus).toHaveBeenCalledWith(1);
  await fireEvent.press(screen.getByTestId('recite-mark-saidForYou-6'));
  expect(onFocus).toHaveBeenLastCalledWith(6);
});

it('without onFocus (the Memorize tab), marks are not buttons', async () => {
  await render(<ReciteThread {...base} drawIn={false} />);
  expect(screen.queryAllByRole('button')).toHaveLength(0);
  expect(screen.getByTestId('recite-thread')).toBeTruthy();
});

it('draws nothing before any width is known', async () => {
  await render(<ReciteThread {...base} width={0} />);
  expect(screen.queryByTestId('recite-thread')).toBeNull();
});
