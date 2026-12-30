import type { ReactElement } from 'react';
import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { config } from '../../../config';
import RoadmapPage from '../../../../app/practice/roadmap';
import RoadmapUnitPage from '../../../../app/practice/roadmap-unit';

jest.mock('expo-router', () => ({
  Redirect: ({ href }: { href: string }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text testID="redirect">{href}</Text>;
  },
  useLocalSearchParams: () => ({ unit: 'g-02' }),
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
}));
jest.mock('../../../api/queries', () => ({ useActiveLearnerId: () => 'learner-1' }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../../config', () => ({ config: { roadmapEnabled: false } }));

const flag = config as { roadmapEnabled: boolean };
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const show = (ui: ReactElement) => render(<SafeAreaProvider initialMetrics={metrics}>{ui}</SafeAreaProvider>);

describe('roadmap routes', () => {
  afterEach(() => {
    flag.roadmapEnabled = false;
  });

  it('send the roadmap page back to the Learn tab while the flag is off', async () => {
    await show(<RoadmapPage />);
    expect(screen.getByTestId('redirect').props.children).toBe('/learn');
  });

  it('send the unit page back to the Learn tab while the flag is off', async () => {
    await show(<RoadmapUnitPage />);
    expect(screen.getByTestId('redirect').props.children).toBe('/learn');
  });

  it('show the roadmap when the flag is on', async () => {
    flag.roadmapEnabled = true;
    await show(<RoadmapPage />);
    expect(screen.queryByTestId('redirect')).toBeNull();
    expect(screen.getByTestId('roadmap')).toBeTruthy();
  });
});
