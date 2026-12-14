import type { ReactElement } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useActiveLearnerId } from '../../../api/queries';
import { copy } from '../../../copy';
import { GrammarRouteScreen } from '../GrammarRoute';
import { ROUTE } from '../route';
import { useRoute } from '../routeStore';
import { GrammarRouteSwift } from '../swift/GrammarRouteSwift';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
}));
jest.mock('../../../api/queries', () => ({ useActiveLearnerId: jest.fn() }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('../../orbits/useSkyMotion', () => ({ useReduceMotion: () => true }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const show = (ui: ReactElement) => render(<SafeAreaProvider initialMetrics={metrics}>{ui}</SafeAreaProvider>);
const english = () => screen.getByTestId('route-sentence-english').props.children;

beforeEach(() => {
  jest.clearAllMocks();
  (useActiveLearnerId as jest.Mock).mockReturnValue('learner-1');
  useRoute.setState({ done: {} });
});

describe.each([
  ['native', GrammarRouteScreen],
  ['SwiftUI', GrammarRouteSwift],
])('Arabic Ladder (%s)', (_name, Screen) => {
  it('opens on the sentence as it stands at the next chapter', async () => {
    await show(<Screen />);
    expect(english()).toBe('This is a book.');
    expect(screen.getAllByTestId('sentence-fresh').map((t) => t.props.children)).toEqual(['هَذَا', 'كِتَابٌ']);
  });

  it('follows the next chapter when earlier ones are done', async () => {
    useRoute.setState({ done: { 'learner-1': ['b1-01', 'b1-02', 'b1-03', 'b1-04a'] } });
    await show(<Screen />);
    expect(english()).toBe('The book is in the house.');
    expect(screen.getByText(copy.grammarRouteFound(4, 24))).toBeTruthy();
  });

  it('a tapped stop shows the sentence there, with only that chapter’s words in gold', async () => {
    await show(<Screen />);
    await fireEvent.press(screen.getByTestId('stop-b1-09'));
    expect(english()).toBe('Muhammad’s new book is on the desk.');
    expect(screen.getAllByTestId('sentence-fresh').map((t) => t.props.children)).toEqual(['الْجَدِيدُ']);
    expect(screen.getByTestId('stop-b1-09').props.accessibilityLabel).toBe(
      `${copy.grammarRouteLesson('9')}, ${copy.grammarSentenceAdds}`,
    );
  });

  it('a stop that adds nothing keeps the sentence from the stop before', async () => {
    await show(<Screen />);
    await fireEvent.press(screen.getByTestId('stop-b1-07'));
    expect(english()).toBe('Muhammad’s book is in the house.');
    expect(screen.getByTestId('stop-b1-07').props.accessibilityLabel).toBe(copy.grammarRouteLesson('7'));
  });

  it('opens the chosen stop’s chapter and every chapter row', async () => {
    await show(<Screen />);
    await fireEvent.press(screen.getByTestId('stop-b1-05'));
    await fireEvent.press(screen.getByRole('button', { name: `${copy.grammarRouteLesson('5')}: ${ROUTE[5].point}` }));
    expect(router.push).toHaveBeenLastCalledWith('/practice/grammar-chapter?wp=b1-05');
    await fireEvent.press(screen.getByTestId('route-b1-23'));
    expect(router.push).toHaveBeenLastCalledWith('/practice/grammar-chapter?wp=b1-23');
  });

  it('says the Arabic is teaching Arabic, not Quran', async () => {
    await show(<Screen />);
    expect(screen.getByText(copy.chapterNotQuran)).toBeTruthy();
  });
});
