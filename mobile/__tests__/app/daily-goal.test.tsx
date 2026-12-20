import { render, screen } from '@testing-library/react-native';
import DailyGoalSheet from '../../app/family/daily-goal';
import { useSetDailyPortion } from '../../src/api/family';
import { useActiveLearnerId, useChapters, useDailyPortion, useMe } from '../../src/api/queries';

jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({ id: 'l2' }) }));
jest.mock('../../src/navigation/router', () => ({ router: { canGoBack: () => true, back: jest.fn(), replace: jest.fn(), push: jest.fn() } }));
jest.mock('../../src/haptics', () => ({ haptics: { select: jest.fn(), success: jest.fn(), warn: jest.fn() } }));
jest.mock('../../src/api/queries', () => ({
  useMe: jest.fn(),
  useChapters: jest.fn(),
  useDailyPortion: jest.fn(),
  useActiveLearnerId: jest.fn(),
}));
jest.mock('../../src/api/family', () => ({ useSetDailyPortion: jest.fn() }));

it('is the Your Daily Portion page, for the Learner in ?id=', async () => {
  (useMe as jest.Mock).mockReturnValue({ data: { learners: [{ id: 'l1' }, { id: 'l2' }] }, error: null });
  (useActiveLearnerId as jest.Mock).mockReturnValue('l1');
  (useChapters as jest.Mock).mockReturnValue({ data: [] });
  (useSetDailyPortion as jest.Mock).mockReturnValue({ mutateAsync: jest.fn() });
  (useDailyPortion as jest.Mock).mockReturnValue({
    data: { settings: { unit: 'pages', amount: 2, ways: 'read', memorizeUnit: null, memorizeAmount: null, reminderTime: null, timezone: 'Africa/Lagos' }, portion: null, memorize: null },
    error: null,
  });
  await render(<DailyGoalSheet />);
  expect(screen.getByRole('header', { name: 'Your Daily Portion' })).toBeTruthy();
  expect(useDailyPortion).toHaveBeenCalledWith('l2');
  expect(screen.getByLabelText('2 pages a day')).toBeTruthy();
});
