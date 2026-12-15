import { StyleSheet } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';
import { ErrorCard } from '../ErrorCard';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('ErrorCard', () => {
  it('shows a round mark, the message and a 50pt Try again button that retries', async () => {
    const onRetry = jest.fn();
    const screen = await render(<ErrorCard error={new Error('boom')} message="Couldn't load the ayat." onRetry={onRetry} />);
    const mark = StyleSheet.flatten(screen.getByTestId('error-card-mark', { includeHiddenElements: true }).props.style);
    expect(mark).toMatchObject({ width: 56, height: 56, borderRadius: 999 });
    const text = StyleSheet.flatten(screen.getByText("Couldn't load the ayat.").props.style);
    expect(text).toMatchObject({ fontSize: 17, textAlign: 'center' });
    const button = screen.getByRole('button', { name: 'Try again' });
    expect(StyleSheet.flatten(button.props.style)).toMatchObject({ minHeight: 50 });
    await fireEvent.press(button, { stopPropagation: jest.fn() });
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('falls back to the error message', async () => {
    const screen = await render(<ErrorCard error={new Error('Network down')} onRetry={() => {}} />);
    expect(screen.getByText('Network down')).toBeTruthy();
  });
});
