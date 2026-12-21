import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import PortionRoute from '../../app/portion';
import { useSetDailyPortion } from '../../src/api/family';
import { useActiveLearnerId, useChapters, useDailyPortion, useMe } from '../../src/api/queries';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({}) }));
jest.mock('../../src/navigation/router', () => ({
  router: { canGoBack: () => true, back: (...a: unknown[]) => mockBack(...a), replace: jest.fn(), push: jest.fn() },
}));
jest.mock('../../src/haptics', () => ({ haptics: { select: jest.fn(), success: jest.fn(), warn: jest.fn() } }));
jest.mock('../../src/api/queries', () => ({
  useMe: jest.fn(),
  useChapters: jest.fn(),
  useDailyPortion: jest.fn(),
  useActiveLearnerId: jest.fn(),
}));
jest.mock('../../src/api/family', () => ({ useSetDailyPortion: jest.fn() }));

const mutateAsync = jest.fn(() => Promise.resolve());
const settings = (over: object = {}) => ({
  unit: 'ayahs',
  amount: 5,
  ways: 'read',
  memorizeUnit: null,
  memorizeAmount: null,
  memorizeStartPosition: null,
  reminderTime: null,
  timezone: 'Africa/Lagos',
  ...over,
});
const having = (s: object | null) =>
  (useDailyPortion as jest.Mock).mockReturnValue({ data: { settings: s, portion: null, memorize: null }, error: null, refetch: jest.fn() });

beforeEach(() => {
  jest.clearAllMocks();
  (useMe as jest.Mock).mockReturnValue({ data: { learners: [{ id: 'l1', name: 'Aisha' }] }, error: null });
  (useActiveLearnerId as jest.Mock).mockReturnValue('l1');
  (useChapters as jest.Mock).mockReturnValue({ data: [{ id: 1, nameSimple: 'Al-Fatihah' }] });
  (useSetDailyPortion as jest.Mock).mockReturnValue({ mutateAsync });
  having(settings());
});

it('opens with three large way cards, Read chosen, and the reading section only', async () => {
  await render(<PortionRoute />);
  expect(screen.getByRole('header', { name: 'Your Daily Portion' })).toBeTruthy();
  const read = screen.getByRole('radio', { name: 'Read' });
  expect(read.props.accessibilityState).toMatchObject({ checked: true, selected: true });
  expect(screen.getByRole('radio', { name: 'Memorize' }).props.accessibilityState.checked).toBe(false);
  expect(screen.getByRole('radio', { name: 'Either' }).props.accessibilityState.checked).toBe(false);
  for (const name of ['Read', 'Memorize', 'Either']) {
    expect(StyleSheet.flatten(screen.getByRole('radio', { name }).props.style).minHeight).toBeGreaterThanOrEqual(64);
  }
  expect(screen.getByTestId('section-read')).toBeTruthy();
  expect(screen.queryByTestId('section-memorize')).toBeNull();
  expect(screen.getByText('Each day: read 5 ayat.')).toBeTruthy();
});

it('shows the memorizing section with its own pace line and the honest note', async () => {
  await render(<PortionRoute />);
  await fireEvent.press(screen.getByRole('radio', { name: 'Memorize' }));
  expect(screen.queryByTestId('section-read')).toBeNull();
  expect(screen.getByTestId('memorize-amount').props.children).toBe('3 ayat a day');
  expect(screen.getByText(/At this pace you memorize the whole Qur’an in about/)).toBeTruthy();
  expect(screen.getByText(/makes those ayat “learning”/)).toBeTruthy();
  expect(screen.getByText('Each day: memorize 3 ayat.')).toBeTruthy();
});

it('either shows both sections and one sentence that says the first finished completes the day', async () => {
  await render(<PortionRoute />);
  await fireEvent.press(screen.getByRole('radio', { name: 'Either' }));
  expect(screen.getByTestId('section-read')).toBeTruthy();
  expect(screen.getByTestId('section-memorize')).toBeTruthy();
  expect(screen.getByTestId('portion-summary').props.children).toBe(
    'Each day: read 5 ayat, or memorize 3 ayat. The first one you finish completes your day.',
  );
  // Minutes cannot be combined with memorizing.
  expect(screen.queryByRole('radio', { name: 'Minutes' })).toBeNull();
});

it('a juz amount steps up to 30 and no further, with its pace', async () => {
  having(settings({ unit: 'juz', amount: 29 }));
  await render(<PortionRoute />);
  expect(screen.getByTestId('portion-amount').props.children).toBe('29 juz a day');
  await fireEvent.press(screen.getByRole('button', { name: 'Increase amount' }));
  expect(screen.getByTestId('portion-amount').props.children).toBe('30 juz a day');
  expect(screen.getByRole('button', { name: 'Increase amount' }).props.accessibilityState.disabled).toBe(true);
  expect(screen.getByText('At this pace you read the whole Qur’an in about 1 day.')).toBeTruthy();
});

it('keeps the old limits: 300 ayat, 40 pages, 120 minutes; memorizing 30 ayat or 5 pages', async () => {
  for (const [unit, max] of [['ayahs', 300], ['pages', 40], ['minutes', 120]] as const) {
    having(settings({ unit, amount: max }));
    const view = await render(<PortionRoute />);
    expect(screen.getByRole('button', { name: 'Increase amount' }).props.accessibilityState.disabled).toBe(true);
    await view.unmount();
  }
  for (const [unit, max] of [['ayahs', 30], ['pages', 5]] as const) {
    having(settings({ ways: 'memorize', memorizeUnit: unit, memorizeAmount: max }));
    const view = await render(<PortionRoute />);
    expect(screen.getByRole('button', { name: 'Increase memorizing amount' }).props.accessibilityState.disabled).toBe(true);
    await view.unmount();
  }
});

it('stepper buttons are at least 44 pt and the amount shrinks to fit', async () => {
  await render(<PortionRoute />);
  for (const name of ['Decrease amount', 'Increase amount']) {
    const style = StyleSheet.flatten(screen.getByRole('button', { name }).props.style);
    expect(style.minWidth).toBeGreaterThanOrEqual(44);
    expect(style.minHeight).toBeGreaterThanOrEqual(44);
  }
  const amount = screen.getByTestId('portion-amount');
  expect(amount.props.numberOfLines).toBe(1);
  expect(amount.props.adjustsFontSizeToFit).toBe(true);
  expect(amount.props.maxFontSizeMultiplier).toBeLessThanOrEqual(2);
  expect(screen.getByLabelText('5 ayat a day')).toBeTruthy();
});

it('hides Start from for minutes', async () => {
  having(settings({ unit: 'minutes', amount: 10 }));
  await render(<PortionRoute />);
  expect(screen.queryByText('Start from')).toBeNull();
  expect(screen.getByLabelText('10 minutes a day')).toBeTruthy();
});

it('saves nothing until Save, then sends the way and both sides and closes', async () => {
  await render(<PortionRoute />);
  await fireEvent.press(screen.getByRole('radio', { name: 'Either' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Increase memorizing amount' }));
  expect(mutateAsync).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Save Daily Portion' }));
  await waitFor(() =>
    expect(mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ ways: 'either', unit: 'ayahs', amount: 5, memorizeUnit: 'ayahs', memorizeAmount: 4, timezone: 'Africa/Lagos' }),
    ),
  );
  await waitFor(() => expect(mockBack).toHaveBeenCalled());
});

it('offers Set a Daily Portion, and saves reading 5 ayat, when none is set', async () => {
  having(null);
  await render(<PortionRoute />);
  expect(screen.getByTestId('portion-amount').props.children).toBe('5 ayat a day');
  await fireEvent.press(screen.getByRole('button', { name: 'Set a Daily Portion' }));
  await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ unit: 'ayahs', amount: 5 })));
});

it('adds the morning and evening adhkar with a switch that saves through Save', async () => {
  await render(<PortionRoute />);
  const sw = screen.getByRole('switch', { name: 'Add morning and evening adhkar' });
  expect(sw.props.value).toBe(false);
  expect(screen.getByText('They show on Today under your portion.')).toBeTruthy();
  await fireEvent(sw, 'valueChange', true);
  expect(mutateAsync).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Save Daily Portion' }));
  await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ includeAdhkar: true })));
});

it('shows the adhkar switch on when the portion has them, and leaves the choice out of a save that did not touch it', async () => {
  having(settings({ includeAdhkar: true }));
  await render(<PortionRoute />);
  expect(screen.getByRole('switch', { name: 'Add morning and evening adhkar' }).props.value).toBe(true);
  await fireEvent.press(screen.getByRole('button', { name: 'Increase amount' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Save Daily Portion' }));
  await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
  expect((mutateAsync.mock.calls as unknown[][])[0][0]).not.toHaveProperty('includeAdhkar');
});

it('shows a failed Save inline and stays on the page', async () => {
  mutateAsync.mockRejectedValueOnce(new Error('Could not save'));
  await render(<PortionRoute />);
  await fireEvent.press(screen.getByRole('button', { name: 'Increase amount' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Save Daily Portion' }));
  expect(await screen.findByText('Could not save')).toBeTruthy();
  expect(mockBack).not.toHaveBeenCalled();
});

it('does not offer to save what is already stored', async () => {
  await render(<PortionRoute />);
  const save = screen.getByRole('button', { name: 'Save Daily Portion' });
  expect(save.props.accessibilityState.disabled).toBe(true);
  await fireEvent.press(save);
  expect(mutateAsync).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Increase amount' }));
  expect(screen.getByRole('button', { name: 'Save Daily Portion' }).props.accessibilityState.disabled).toBe(false);
});

it('offers the start as two pills, and a surah list once that pill is picked', async () => {
  await render(<PortionRoute />);
  const pill = screen.getByRole('radio', { name: 'Choose a surah' });
  expect(StyleSheet.flatten(pill.props.style).minHeight).toBeGreaterThanOrEqual(44);
  await fireEvent.press(pill);
  expect(screen.getByRole('radio', { name: 'Choose a surah' }).props.accessibilityState.checked).toBe(true);
  await fireEvent.press(screen.getByRole('radio', { name: /Al-Fatihah/ }));
  await fireEvent.press(screen.getByRole('button', { name: 'Save Daily Portion' }));
  await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ startPosition: '1:1' })));
});
