import { render } from '@testing-library/react-native';
import { router } from 'expo-router';
import LessonRoute from '../../app/practice/lesson';
import QuizRoute from '../../app/practice/quiz';

const mockSeen: { onClose?: () => void } = {};
const mockScreen = (props: { onClose: () => void }) => {
  mockSeen.onClose = props.onClose;
  return null;
};

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => false) },
  useLocalSearchParams: () => ({ mode: 'meaning', topic: 't1' }),
}));
jest.mock('../../src/ui/swift/available', () => ({ swiftUIScreens: () => false }));
jest.mock('../../src/features/lessons/QuranLessonScreen', () => ({ QuranLessonScreen: (p: never) => mockScreen(p) }));
jest.mock('../../src/features/lessons/swift/QuranLessonSwift', () => ({ QuranLessonSwift: () => null }));
jest.mock('../../src/features/practice/QuizSession', () => ({ QuizSession: (p: never) => mockScreen(p) }));
jest.mock('../../src/features/practice/swift/QuizSwift', () => ({ QuizSwift: () => null }));

beforeEach(() => {
  jest.clearAllMocks();
  mockSeen.onClose = undefined;
});

describe.each([
  ['lesson', LessonRoute],
  ['quiz', QuizRoute],
])('closing the %s', (_name, Route) => {
  it('goes back when there is somewhere to go back to', async () => {
    (router.canGoBack as jest.Mock).mockReturnValue(true);
    await render(<Route />);
    mockSeen.onClose?.();
    expect(router.back).toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('lands on Learn when opened cold', async () => {
    (router.canGoBack as jest.Mock).mockReturnValue(false);
    await render(<Route />);
    mockSeen.onClose?.();
    expect(router.replace).toHaveBeenCalledWith('/learn');
  });
});
