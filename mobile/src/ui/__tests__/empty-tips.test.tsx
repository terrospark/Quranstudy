import { fireEvent, render, screen } from '@testing-library/react-native';
import { EmptyState } from '../EmptyState';
import { Tip } from '../Tip';
import { useTips } from '../../state/tips';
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

describe('one-time tips', () => {
  beforeEach(() => useTips.setState({ seen: [] }));

  it('the reader tip walks through four steps, then Next goes away', async () => {
    await render(<Tip id="reader" />);
    expect(screen.getByText(copy.readerTip)).toBeTruthy();
    expect(screen.getByText(copy.tipStep(1, 4))).toBeTruthy();
    await fireEvent.press(screen.getByTestId('tip-reader-next'));
    expect(screen.getByText(copy.readerTip2)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('tip-reader-next'));
    await fireEvent.press(screen.getByTestId('tip-reader-next'));
    expect(screen.getByText(copy.readerTip4)).toBeTruthy();
    expect(screen.getByText(copy.tipStep(4, 4))).toBeTruthy();
    expect(screen.queryByTestId('tip-reader-next')).toBeNull();
  });

  it('a tip with one step has no Next and no step count', async () => {
    await render(<Tip id="tafsir" />);
    expect(screen.queryByTestId('tip-tafsir-next')).toBeNull();
  });

  it('shows a tip once and reset makes it available again', async () => {
    const first = await render(<Tip id="reader" />);
    expect(screen.getByTestId('tip-reader')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Dismiss tip' }));
    expect(screen.queryByTestId('tip-reader')).toBeNull();
    expect(useTips.getState().seen).toContain('reader');
    useTips.getState().reset();
    first.unmount();
    await render(<Tip id="reader" />);
    expect(screen.getByTestId('tip-reader')).toBeTruthy();
  });
});
