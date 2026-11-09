import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useTabBar } from '../../state/tabBar';
import { LargeTitle } from '../LargeTitle';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const wrap = (el: React.ReactElement) => (
  <SafeAreaProvider initialMetrics={{ frame, insets }}>{el}</SafeAreaProvider>
);

const scroll = (y: number) =>
  fireEvent.scroll(screen.getByTestId('large-title-scroll'), {
    nativeEvent: { contentOffset: { y } },
  });

beforeEach(() => useTabBar.setState({ tucked: false, anchor: 0 }));

it('collapses past 52 pt and exposes a single header', async () => {
  await render(wrap(<LargeTitle title="Today" />));
  expect(screen.queryByTestId('collapsed-title')).toBeNull();
  await act(async () => scroll(100));
  expect(screen.getByTestId('collapsed-title')).toBeTruthy();
  expect(screen.getAllByRole('header')).toHaveLength(1);
});

it('feeds the tab bar unless tabBarScroll is false', async () => {
  await render(wrap(<LargeTitle title="Today" />));
  await act(async () => scroll(200));
  expect(useTabBar.getState().tucked).toBe(true);
  useTabBar.setState({ tucked: false, anchor: 0 });
  await screen.unmount();
  await render(wrap(<LargeTitle title="Settings" tabBarScroll={false} />));
  await act(async () => scroll(200));
  expect(useTabBar.getState().tucked).toBe(false);
});

it('shows the ripple loader only while refreshing', async () => {
  await render(wrap(<LargeTitle title="Today" />));
  expect(screen.queryByTestId('refresh-loader')).toBeNull();
  await screen.unmount();
  await render(wrap(<LargeTitle title="Today" refreshing />));
  expect(screen.getByTestId('refresh-loader')).toBeTruthy();
});

it('keeps the pinned content under the collapsed bar', async () => {
  await render(wrap(<LargeTitle title="Read" pinned={<Text>Switch</Text>} />));
  expect(screen.getAllByText('Switch')).toHaveLength(1);
  expect(screen.queryByTestId('pinned-collapsed')).toBeNull();
  await act(async () => scroll(100));
  expect(screen.getByTestId('pinned-collapsed')).toBeTruthy();
});

it('draws the top slot above the title and hides it once collapsed', async () => {
  await render(wrap(<LargeTitle title="Yusuf" top={<Text>‹ Back</Text>} />));
  const tree = JSON.stringify(screen.toJSON());
  expect(tree.indexOf('‹ Back')).toBeGreaterThan(-1);
  expect(tree.indexOf('‹ Back')).toBeLessThan(tree.indexOf('Yusuf'));
  await act(async () => scroll(100));
  expect(screen.getByTestId('large-title-top', { includeHiddenElements: true }).props.accessibilityElementsHidden).toBe(true);
});
