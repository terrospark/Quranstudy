import { render } from '@testing-library/react-native';
import { router } from 'expo-router';
import Review from '../../app/review';
import { useActiveLearnerId } from '../../src/api/queries';
import { ReviewSession } from '../../src/features/review/ReviewSession';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
}));
jest.mock('../../src/api/queries', () => ({ useActiveLearnerId: jest.fn(), useDailyPortion: jest.fn(() => ({ data: undefined })) }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../src/features/review/ReviewSession', () => ({ ReviewSession: jest.fn(() => null) }));

const session = ReviewSession as unknown as jest.Mock;
const props = () => session.mock.calls.at(-1)?.[0] as { learnerId: string | null; onExit: () => void };

beforeEach(() => {
  jest.clearAllMocks();
  (useActiveLearnerId as jest.Mock).mockReturnValue('l1');
});

it('runs the session for the active learner and goes back on exit', async () => {
  await render(<Review />);
  expect(props().learnerId).toBe('l1');
  props().onExit();
  expect(router.back).toHaveBeenCalled();
});

it('falls back to Memorize when there is nothing to go back to', async () => {
  (router.canGoBack as jest.Mock).mockReturnValue(false);
  await render(<Review />);
  props().onExit();
  expect(router.replace).toHaveBeenCalledWith('/memorize');
});
