import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { copy } from '../../../copy';
import { ReciteAmountPicker } from '../ReciteAmountPicker';
import { useReciteChoice, type ReciteAmount } from '../reciteChoice';
import { applyAmount } from '../recitePassage';

jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));

const tones = { ink: '#eeeeee', soft: '#aaaaaa', gold: '#c9a227', outline: '#222222' };
const suggested = { chapter: 2, from: 8, to: 12 };
/** Draws the picker as the card does: the amount in the store, cut to the surah's length. */
function Live({ ayat = 286 }: { ayat?: number }) {
  const amount = useReciteChoice((s) => s.amount);
  const cut = amount ? applyAmount(suggested, amount, ayat) : null;
  return <ReciteAmountPicker range={cut?.range ?? suggested} chosen={cut} tones={tones} />;
}
const set = (amount: ReciteAmount | null) => useReciteChoice.setState({ chapter: null, amount });
const amount = () => useReciteChoice.getState().amount;

beforeEach(() => set(null));

it('starts on the suggestion, with nothing to count', async () => {
  await render(<Live />);
  expect(screen.getByRole('radio', { name: copy.reciteAmountSuggested }).props.accessibilityState.checked).toBe(true);
  expect(screen.queryByTestId('recite-amount-count')).toBeNull();
});

it('Ayat begins at the length already shown; Pages at one; Suggested goes back', async () => {
  await render(<Live />);
  await fireEvent.press(screen.getByRole('radio', { name: copy.unitAyat }));
  expect(amount()).toEqual({ unit: 'ayat', count: 5 });
  await fireEvent.press(screen.getByRole('radio', { name: copy.unitPages }));
  expect(amount()).toEqual({ unit: 'pages', count: 1 });
  expect(screen.getByText(copy.reciteAmountPages(1))).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: copy.reciteAmountSuggested }));
  expect(amount()).toBeNull();
});

it('steps by one and keeps a start the learner pointed from', async () => {
  const from = { chapter: 2, verse: 8 };
  set({ unit: 'ayat', count: 3, from });
  await render(<Live />);
  await fireEvent.press(screen.getByRole('button', { name: copy.increaseAmount }));
  expect(amount()).toEqual({ unit: 'ayat', count: 4, from });
  await fireEvent.press(screen.getByRole('button', { name: copy.decreaseAmount }));
  expect(amount()).toEqual({ unit: 'ayat', count: 3, from });
});

it('more than the surah has left: counts what is left, says so, and steps down from there', async () => {
  set({ unit: 'ayat', count: 40 });
  await render(<Live ayat={14} />);
  expect(screen.getByText(copy.reciteSurahAyat(7))).toBeTruthy();
  expect(screen.getByText(copy.reciteEndsSurah)).toBeTruthy();
  expect(screen.getByRole('button', { name: copy.increaseAmount }).props.accessibilityState.disabled).toBe(true);
  await fireEvent.press(screen.getByRole('button', { name: copy.decreaseAmount }));
  expect(amount()?.count).toBe(6);
});

it('held down, it keeps stepping, and stops at the end of the surah', async () => {
  jest.useFakeTimers();
  try {
    set({ unit: 'ayat', count: 3 });
    await render(<Live ayat={14} />);
    await fireEvent(screen.getByTestId('recite-amount-more'), 'longPress');
    // One repeat at a time, so the card redraws between them as it does on a phone.
    const seen: (number | undefined)[] = [];
    for (let i = 0; i < 45; i++) {
      await act(async () => jest.advanceTimersByTime(110));
      seen.push(amount()?.count);
    }
    expect(seen.slice(0, 5)).toEqual([4, 5, 6, 7, 7]);
    expect(amount()?.count).toBe(7);
  } finally {
    jest.useRealTimers();
  }
});

it('held down and let go, it stops where it is', async () => {
  jest.useFakeTimers();
  try {
    set({ unit: 'ayat', count: 3 });
    await render(<Live ayat={286} />);
    const more = screen.getByTestId('recite-amount-more');
    await fireEvent(more, 'longPress');
    for (let i = 0; i < 2; i++) await act(async () => jest.advanceTimersByTime(110));
    await fireEvent(more, 'pressOut');
    for (let i = 0; i < 5; i++) await act(async () => jest.advanceTimersByTime(110));
    expect(amount()?.count).toBe(5);
  } finally {
    jest.useRealTimers();
  }
});
