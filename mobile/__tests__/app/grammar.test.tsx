import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import GrammarRoute from '../../app/practice/grammar';
import GrammarTopicRoute from '../../app/practice/grammar-topic';
import { copy } from '../../src/copy';
import { swiftUIScreens } from '../../src/ui/swift/available';

jest.mock('../../src/ui/swift/available', () => ({ swiftUIScreens: jest.fn() }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => false) },
  useLocalSearchParams: jest.fn(() => ({ id: 'nope' })),
}));
jest.mock('../../src/api/queries', () => ({ useActiveLearnerId: jest.fn(() => 'L1'), useChapters: jest.fn(() => ({ data: [] })) }));
jest.mock('../../src/api/grammar', () => ({
  ...jest.requireActual('../../src/api/grammar'),
  useGrammarCatalog: jest.fn(() => ({ data: { version: 1, topics: [], items: [], byId: new Map() }, error: null, refetch: jest.fn() })),
  useGrammarProgress: jest.fn(() => ({ data: { topics: {}, items: {} }, error: null, refetch: jest.fn() })),
}));
jest.mock('../../src/haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const show = (ui: React.ReactElement) => render(<SafeAreaProvider initialMetrics={metrics}>{ui}</SafeAreaProvider>);

beforeEach(() => jest.clearAllMocks());

describe('/practice/grammar', () => {
  it('shows the React Native Grammar home where SwiftUI screens are off', async () => {
    (swiftUIScreens as jest.Mock).mockReturnValue(false);
    await show(<GrammarRoute />);
    expect(screen.getByTestId('grammar-home')).toBeTruthy();
    expect(screen.getByText(copy.grammarHomeTitle)).toBeTruthy();
  });

  it('shows the SwiftUI Grammar home where they are on', async () => {
    (swiftUIScreens as jest.Mock).mockReturnValue(true);
    await show(<GrammarRoute />);
    expect(screen.queryByTestId('grammar-home')).toBeNull();
    expect(screen.getByTestId('grammar-home-swift')).toBeTruthy();
  });
});

describe('/practice/grammar-topic', () => {
  it('goes to Learn when there is nothing to go back to', async () => {
    (swiftUIScreens as jest.Mock).mockReturnValue(false);
    await show(<GrammarTopicRoute />);
    await fireEvent.press(screen.getByRole('button', { name: copy.readerBack }));
    expect(router.replace).toHaveBeenCalledWith('/learn');
  });
});
