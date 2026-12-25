import { fireEvent, render, screen } from '@testing-library/react-native';
import { useInterfaceLanguage } from '../../../i18n/store';
import { StatTiles } from '../StatTiles';
import type { TodayStats } from '../useTodayCards';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const HIDDEN = { includeHiddenElements: true };
const stats = (streak: number, band: Partial<TodayStats['band']> = {}): TodayStats => ({
  streak,
  longest: 30,
  band: { graceUsedOn: null, missed: [], today: '2026-12-24', completed: false, ...band },
  ayatRead: 84,
  week: null,
  unit: 'ayahs',
});
const layOut = () =>
  fireEvent(screen.getByTestId('stat-tile-label', HIDDEN).parent!.parent!, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 240, height: 60 } } });

beforeEach(() => useInterfaceLanguage.setState({ account: 'en', byLearner: {} }));

it('shows the streak, its unit and the best streak, and speaks them as one', async () => {
  await render(<StatTiles stats={stats(12)} />);
  expect(screen.getByTestId('stat-tile-value')).toHaveTextContent('12');
  expect(screen.getByTestId('stat-tile-unit')).toHaveTextContent('days');
  expect(screen.getByTestId('stat-tile-best')).toHaveTextContent(/30$/);
  expect(screen.getByTestId('stat-tile').props.accessibilityLabel).toMatch(/12.*30$/);
});

it('says one day, not one days', async () => {
  await render(<StatTiles stats={stats(1)} />);
  expect(screen.getByTestId('stat-tile-unit')).toHaveTextContent('day');
});

it('weaves the band once it knows its width, hidden from screen readers', async () => {
  await render(<StatTiles stats={stats(12)} />);
  expect(screen.queryByTestId('streak-band', HIDDEN)).toBeNull();
  await layOut();
  expect(screen.getByTestId('streak-band', HIDDEN)).toBeTruthy();
  expect(screen.queryByTestId('streak-band')).toBeNull();
});

it('mirrors in Arabic', async () => {
  useInterfaceLanguage.setState({ account: 'ar', byLearner: {} });
  await render(<StatTiles stats={stats(3)} />);
  expect(screen.getByTestId('stat-tile')).toHaveStyle({ direction: 'rtl' });
});
