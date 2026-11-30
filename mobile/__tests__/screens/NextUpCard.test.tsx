import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { copy } from '../../src/copy';
import { NextUpCard } from '../../src/screens/practice/NextUpCard';

jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useIsFocused: jest.fn(() => true) }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const wrap = (ui: React.ReactNode) => <SafeAreaProvider initialMetrics={{ frame, insets }}>{ui}</SafeAreaProvider>;

describe('NextUpCard', () => {
  it('shows review with the count when words are due', async () => {
    const onReview = jest.fn();
    await render(wrap(<NextUpCard due={7} onReview={onReview} onWordPath={jest.fn()} />));
    expect(screen.getByText(copy.nextUpReview(7))).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.nextUpReviewCta }));
    expect(onReview).toHaveBeenCalled();
  });

  it('continues the word path when nothing is due', async () => {
    const onWordPath = jest.fn();
    await render(wrap(<NextUpCard due={0} onReview={jest.fn()} onWordPath={onWordPath} />));
    expect(screen.getByText(copy.nextUpContinue)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.nextUpContinueCta }));
    expect(onWordPath).toHaveBeenCalled();
  });

  it('caps huge counts', () => {
    expect(copy.nextUpReview(1200)).toContain('999+');
  });
});
