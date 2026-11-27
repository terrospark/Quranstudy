import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import DailyGoalSheet from '../../app/family/daily-goal';
import { useSetDailyPortion } from '../../src/api/family';
import { useChapters, useDailyPortion, useMe } from '../../src/api/queries';

jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({ id: 'l1' }) }));
jest.mock('../../src/haptics', () => ({ haptics: { select: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('../../src/api/queries', () => ({ useMe: jest.fn(), useChapters: jest.fn(), useDailyPortion: jest.fn() }));
jest.mock('../../src/api/family', () => ({ useSetDailyPortion: jest.fn() }));

const mutateAsync = jest.fn(() => Promise.resolve());
const settings = (unit: string, amount: number) => ({ unit, amount, reminderTime: null, timezone: 'Africa/Lagos' });
const having = (s: object | null) =>
  (useDailyPortion as jest.Mock).mockReturnValue({ data: { settings: s, portion: null }, error: null, refetch: jest.fn() });

beforeEach(() => {
  jest.clearAllMocks();
  (useMe as jest.Mock).mockReturnValue({ data: { learners: [{ id: 'l1', name: 'Aisha' }] }, error: null });
  (useChapters as jest.Mock).mockReturnValue({ data: [{ id: 1, nameSimple: 'Al-Fatihah' }] });
  (useSetDailyPortion as jest.Mock).mockReturnValue({ mutateAsync });
  having(settings('ayahs', 5));
});

it('shows the sub-line and the Portion unit label', async () => {
  await render(<DailyGoalSheet />);
  expect(screen.getByRole('header', { name: 'Daily Portion' })).toBeTruthy();
  expect(screen.getByText('A small amount, every day')).toBeTruthy();
  expect(screen.getByText('Portion unit')).toBeTruthy();
  expect(screen.getByText('Start from')).toBeTruthy();
});

it('stepper buttons are at least 44 pt and labelled', async () => {
  await render(<DailyGoalSheet />);
  for (const name of ['Decrease amount', 'Increase amount']) {
    const style = StyleSheet.flatten(screen.getByRole('button', { name }).props.style);
    expect(style.minWidth).toBeGreaterThanOrEqual(44);
    expect(style.minHeight).toBeGreaterThanOrEqual(44);
  }
  expect(screen.getByLabelText('5 ayat a day')).toBeTruthy();
  // AccessibleText resolves the display family to what the platform draws, so the token is read before that.
  const [asked] = screen.getByTestId('portion-amount').props.style as [object];
  expect(StyleSheet.flatten(asked)).toMatchObject({ fontFamily: 'Fraunces-SemiBold', fontSize: 34 });
  expect(screen.getByTestId('portion-amount').props.children).toBe('5');
});

it('still stops at 300 ayat, 40 pages, 120 minutes', async () => {
  for (const [unit, max] of [['ayahs', 300], ['pages', 40], ['minutes', 120]] as const) {
    having(settings(unit, max));
    const view = await render(<DailyGoalSheet />);
    expect(screen.getByRole('button', { name: 'Increase amount' }).props.accessibilityState.disabled).toBe(true);
    expect(screen.getByTestId('portion-amount').props.children).toBe(String(max));
    await view.unmount();
    having(settings(unit, max - 1));
    const below = await render(<DailyGoalSheet />);
    expect(screen.getByRole('button', { name: 'Increase amount' }).props.accessibilityState.disabled).toBe(false);
    await below.unmount();
  }
});

it('hides Start from for minutes', async () => {
  having(settings('minutes', 10));
  await render(<DailyGoalSheet />);
  expect(screen.queryByText('Start from')).toBeNull();
  expect(screen.getByLabelText('10 minutes a day')).toBeTruthy();
});

it('amount does not clip at font scale 2', async () => {
  having(settings('ayahs', 300));
  await render(<DailyGoalSheet />);
  const amount = screen.getByTestId('portion-amount');
  expect(amount.props.numberOfLines).toBe(1);
  expect(amount.props.adjustsFontSizeToFit).toBe(true);
  expect(amount.props.maxFontSizeMultiplier).toBeLessThanOrEqual(2);
  expect(StyleSheet.flatten(amount.props.style)).toMatchObject({ flexShrink: 1, minWidth: 0 });
});

it('offers Set a Daily Portion, and saves the default, when none is set', async () => {
  having(null);
  await render(<DailyGoalSheet />);
  expect(screen.getByTestId('portion-amount').props.children).toBe('5');
  await fireEvent.press(screen.getByRole('button', { name: 'Set a Daily Portion' }));
  expect(mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ unit: 'ayahs', amount: 5 }));
});
