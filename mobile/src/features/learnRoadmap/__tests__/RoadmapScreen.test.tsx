import type { ReactElement } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useActiveLearnerId } from '../../../api/queries';
import { useRoute } from '../../grammar/routeStore';
import { ROADMAP_LABELS as L } from '../labels';
import { ROADMAP_UNITS } from '../levels';
import { RoadmapScreen } from '../RoadmapScreen';
import { useRoadmap } from '../progressStore';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
}));
jest.mock('../../../api/queries', () => ({ useActiveLearnerId: jest.fn() }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const show = (ui: ReactElement) => render(<SafeAreaProvider initialMetrics={metrics}>{ui}</SafeAreaProvider>);

beforeEach(() => {
  jest.clearAllMocks();
  (useActiveLearnerId as jest.Mock).mockReturnValue('learner-1');
  useRoute.setState({ done: {}, climbs: {} });
  useRoadmap.setState({ unitsDone: {}, rulesDone: {}, climbs: {}, wordState: {}, seeded: {} });
});

describe('the roadmap screen', () => {
  it('shows six levels, with Level 1 open and its ten units listed', async () => {
    await show(<RoadmapScreen />);
    for (let n = 1; n <= 6; n++) expect(screen.getByTestId(`roadmap-level-${n}`)).toBeTruthy();
    expect(ROADMAP_UNITS).toHaveLength(10);
    for (const u of ROADMAP_UNITS) expect(screen.getByTestId(`roadmap-unit-${u.id}`)).toBeTruthy();
  });

  it('counts finished units for the Learner', async () => {
    useRoadmap.setState({ unitsDone: { 'learner-1': ['g-01', 'g-02'] } });
    await show(<RoadmapScreen />);
    expect(screen.getByTestId('roadmap-count').props.children).toBe(L.unitsDone(2, 10));
  });

  it('opens a unit on its own page', async () => {
    await show(<RoadmapScreen />);
    fireEvent.press(screen.getByTestId('roadmap-unit-g-03'));
    expect(router.push).toHaveBeenCalledWith('/practice/roadmap-unit?unit=g-03');
  });

  it('hides a level when it is closed', async () => {
    await show(<RoadmapScreen />);
    expect(screen.getByTestId('roadmap-unit-g-01')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByLabelText(L.levelName(1)));
    });
    expect(screen.queryByTestId('roadmap-unit-g-01')).toBeNull();
  });

  it('says so when no Learner is chosen', async () => {
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await show(<RoadmapScreen />);
    expect(screen.getByText(L.noLearner)).toBeTruthy();
  });
});
