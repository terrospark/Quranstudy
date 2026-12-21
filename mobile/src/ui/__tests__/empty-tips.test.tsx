import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { EmptyState } from '../EmptyState';
import { Tip } from '../Tip';
import { useTips } from '../../state/tips';
import { DONE_MS, QUIET_MS, hintDid, resetAllHints } from '../../features/hints';
import { copy } from '../../copy';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('EmptyState', () => {
  it('renders an action and invokes it', async () => {
    const action = jest.fn();
    await render(<EmptyState title="No items" message="Add one next." actionLabel="Add item" onAction={action} />);
    expect(screen.getByText('No items')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Add item' }));
    expect(action).toHaveBeenCalledTimes(1);
  });
});

async function advance(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

describe('one-time tips', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    resetAllHints();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('shows the tafsir tip after a quiet moment, as one line with Not now and no arrow, dots or Skip tips', async () => {
    await render(<Tip id="tafsir.size" />);
    expect(screen.queryByText(copy.tafsirTip)).toBeNull();
    await advance(QUIET_MS);
    expect(screen.getByText(copy.tafsirTip)).toBeTruthy();
    expect(screen.getByTestId('hint-tafsir.size-not-now')).toBeTruthy();
    expect(screen.queryByTestId('hint-tafsir.size-arrow')).toBeNull();
    expect(screen.queryByTestId('hint-tafsir.size-dots')).toBeNull();
    expect(screen.queryByTestId('hint-tafsir.size-stop')).toBeNull();
  });

  it('doing the thing shows the tick, then the tip is gone and stays gone on a fresh mount', async () => {
    const first = await render(<Tip id="tafsir.size" />);
    await advance(QUIET_MS);
    await act(async () => hintDid('tafsir.size'));
    expect(screen.getByTestId('hint-tafsir.size-tick')).toBeTruthy();
    await advance(DONE_MS);
    expect(screen.queryByTestId('hint-tafsir.size')).toBeNull();
    await first.unmount();
    await render(<Tip id="tafsir.size" />);
    await advance(QUIET_MS * 3);
    expect(screen.queryByTestId('hint-tafsir.size')).toBeNull();
  });

  it('shows nothing, and takes no space, while hidden, then shows after a quiet moment once it is not', async () => {
    const view = await render(<Tip id="practice.word" hidden />);
    await advance(QUIET_MS * 3);
    expect(screen.queryByTestId('hint-practice.word')).toBeNull();
    expect(view.toJSON()).toBeNull();
    await view.rerender(<Tip id="practice.word" />);
    await advance(QUIET_MS);
    expect(screen.getByText(copy.practiceTip)).toBeTruthy();
  });

  it('hides at once when the moment stops being quiet', async () => {
    const view = await render(<Tip id="practice.word" />);
    await advance(QUIET_MS);
    expect(screen.getByText(copy.practiceTip)).toBeTruthy();
    await view.rerender(<Tip id="practice.word" hidden />);
    expect(screen.queryByText(copy.practiceTip)).toBeNull();
  });

  it('someone who saw the old Practice tip never sees the new one', async () => {
    useTips.setState({ seen: ['practice'] });
    await render(<Tip id="practice.word" />);
    await advance(QUIET_MS * 3);
    expect(screen.queryByTestId('hint-practice.word')).toBeNull();
    expect(screen.queryByText(copy.practiceTip)).toBeNull();
  });

  it('Not now twice, on two visits, retires it', async () => {
    const first = await render(<Tip id="practice.word" />);
    await advance(QUIET_MS);
    await fireEvent.press(screen.getByTestId('hint-practice.word-not-now'));
    expect(screen.queryByTestId('hint-practice.word')).toBeNull();
    await first.unmount();
    const second = await render(<Tip id="practice.word" />);
    await advance(QUIET_MS);
    expect(screen.getByTestId('hint-practice.word')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('hint-practice.word-not-now'));
    await second.unmount();
    await render(<Tip id="practice.word" />);
    await advance(QUIET_MS * 3);
    expect(screen.queryByTestId('hint-practice.word')).toBeNull();
  });

  it('Show tips again brings a retired tip back', async () => {
    hintDid('tafsir.size');
    resetAllHints();
    await render(<Tip id="tafsir.size" />);
    await advance(QUIET_MS);
    expect(screen.getByText(copy.tafsirTip)).toBeTruthy();
  });
});
