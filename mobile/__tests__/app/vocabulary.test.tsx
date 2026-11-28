import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import PracticeVocabularyRoute from '../../app/practice/vocabulary';
import { copy } from '../../src/copy';
import { swiftUIScreens } from '../../src/ui/swift/available';

jest.mock('../../src/ui/swift/available', () => ({ swiftUIScreens: jest.fn() }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
}));
jest.mock('../../src/api/queries', () => ({ useActiveLearnerId: jest.fn(() => 'learner-1') }));
jest.mock('../../src/api/vocab', () => ({
  ...jest.requireActual('../../src/api/vocab'),
  useVocabSummary: jest.fn(() => ({ data: undefined, isLoading: true, error: null, refetch: jest.fn() })),
}));
jest.mock('../../src/features/practice/useHeroWord', () => ({ useHeroWord: () => null }));
jest.mock('../../src/haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const show = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <PracticeVocabularyRoute />
    </SafeAreaProvider>,
  );

describe('/practice/vocabulary', () => {
  it('opens the React Native Words home where SwiftUI screens are off', async () => {
    (swiftUIScreens as jest.Mock).mockReturnValue(false);
    await show();
    expect(screen.getByTestId('words-home')).toBeTruthy();
    expect(screen.getByText(copy.wordsHomeSub)).toBeTruthy();
  });

  it('opens the SwiftUI Words home where they are on', async () => {
    (swiftUIScreens as jest.Mock).mockReturnValue(true);
    await show();
    expect(screen.queryByTestId('words-home')).toBeNull();
    expect(screen.getByText(copy.wordsHomeSub)).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.quickPractice })).toBeTruthy();
  });
});
