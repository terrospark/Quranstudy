import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import GrammarPage from '../../app/practice/grammar';
import { copy } from '../../src/copy';
import { ROUTE, openLevels } from '../../src/features/grammar/route';
import { useRoute } from '../../src/features/grammar/routeStore';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => false) },
}));
jest.mock('../../src/api/queries', () => ({ useActiveLearnerId: jest.fn(() => 'L1') }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const show = (ui: React.ReactElement) => render(<SafeAreaProvider initialMetrics={metrics}>{ui}</SafeAreaProvider>);

beforeEach(() => {
  jest.clearAllMocks();
  useRoute.setState({ done: {} });
});

describe('/practice/grammar', () => {
  it('is the Arabic Ladder: every chapter listed, no old grammar topics or Stops', async () => {
    await show(<GrammarPage />);
    expect(screen.getByTestId('grammar-route')).toBeTruthy();
    // The Learner's own level is open; the others unfold when their heading is pressed.
    for (const l of openLevels())
      if (!screen.queryByTestId(`ladder-rungs-${l.id}`)) await fireEvent.press(screen.getByTestId(`ladder-level-head-${l.id}`));
    for (const w of ROUTE) expect(screen.getByTestId(`route-${w.id}`)).toBeTruthy();
    expect(screen.queryByTestId('grammar-gallery')).toBeNull();
    expect(screen.queryByTestId('grammar-home')).toBeNull();
    // Unfolding every level draws all 99 rungs, which takes longer than the default limit when the whole suite runs.
  }, 30_000);

  it('offers the first chapter not done as the next one', async () => {
    useRoute.setState({ done: { L1: [ROUTE[0].id] } });
    await show(<GrammarPage />);
    expect(screen.getByTestId('ladder-today')).toHaveTextContent(new RegExp(ROUTE[1].point.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    await fireEvent.press(screen.getByTestId('route-next'));
    expect(router.push).toHaveBeenCalledWith(`/practice/grammar-chapter?wp=${ROUTE[1].id}`);
  });

  it('shows no next chapter once all are done, and goes to Learn when opened cold', async () => {
    useRoute.setState({ done: { L1: ROUTE.map((w) => w.id) } });
    await show(<GrammarPage />);
    expect(screen.queryByTestId('route-next')).toBeNull();
    expect(screen.getByTestId('route-tally')).toHaveTextContent(copy.grammarRouteFound(ROUTE.length, ROUTE.length));
    await fireEvent.press(screen.getByTestId('grammar-back'));
    expect(router.replace).toHaveBeenCalledWith('/learn');
  });
});
