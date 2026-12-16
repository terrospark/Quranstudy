import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { copy } from '../../../copy';
import { LearnDoors, REVIEW_ROUTE, WORDS_ROUTE } from '../LearnPathList';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('../../settings/studyPrefs', () => ({ withSessionLength: (r: string) => r }));

beforeEach(() => jest.clearAllMocks());

describe('LearnDoors', () => {
  it('shows only the Words door when nothing is due', async () => {
    await render(<LearnDoors dueCount={0} topicCount={null} />);
    expect(screen.getByTestId('door-words')).toBeTruthy();
    expect(screen.queryByTestId('door-review')).toBeNull();
    expect(screen.queryByTestId('door-grammar')).toBeNull();
    await fireEvent.press(screen.getByTestId('door-words'));
    expect(router.push).toHaveBeenCalledWith(WORDS_ROUTE);
  });

  it('puts Review beside Words with its count, and reads both out', async () => {
    await render(<LearnDoors dueCount={4} topicCount={null} />);
    expect(screen.getByTestId('door-review').props.accessibilityLabel).toBe(
      `${copy.reviewAndStrengthen}, ${copy.dueCount(4)}`,
    );
    expect(screen.getByText(copy.dueCount(4))).toBeTruthy();
    await fireEvent.press(screen.getByTestId('door-review'));
    expect(router.push).toHaveBeenCalledWith(REVIEW_ROUTE);
  });
});
