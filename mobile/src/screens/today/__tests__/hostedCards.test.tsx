import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { AdhkarCard } from '../../../features/adhkar/AdhkarCard';
import { StatTiles } from '../../../features/today/StatTiles';
import type { TodayStats } from '../../../features/today/useTodayCards';
import { useInterfaceLanguage } from '../../../i18n/store';
import { SettingsToolbarButton } from '../SettingsToolbarButton';

jest.mock('../../../state/childPhone', () => ({ useSettingsClosed: () => false }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('../../../features/prayer/usePrayerData', () => ({ usePrayerData: () => ({ times: null, location: null, now: new Date() }) }));
jest.mock('../../../features/prayer/location', () => ({ usePrayerLocation: () => ({ deviceLocationActive: false }) }));
jest.mock('../../../state/childDevice', () => ({ useIsChildDevice: () => false }));
jest.mock('@expo/ui/swift-ui', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return {
    Button: (p: object) => <View testID="native-button" {...p} />,
    Image: (p: object) => <View testID="native-image" {...p} />,
  };
});

const stats: TodayStats = {
  streak: 4, longest: 30, ayatRead: 5, week: null, unit: 'ayahs',
  band: { graceUsedOn: null, missed: [], today: '2026-12-25', completed: true },
};
const box = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as never) as { width?: number; paddingHorizontal?: number };

beforeEach(() => useInterfaceLanguage.setState({ account: 'en', byLearner: {} }));

// The SwiftUI page has its own margins, and a hosted card is laid out once before SwiftUI tells it a
// width: a line of text then runs off the card. So a hosted card is given its width and adds no margin.
it('draws a hosted Hisn card at exactly the column it is given', async () => {
  await render(<AdhkarCard width={343} />);
  const pad = box(screen.getByTestId('adhkar-card-row').parent!);
  expect(pad.width).toBe(343);
  expect(pad.paddingHorizontal ?? 0).toBe(0);
});

it('draws hosted streak tiles at exactly the column they are given', async () => {
  await render(<StatTiles stats={stats} width={343} />);
  const pad = box(screen.getByTestId('stat-tiles'));
  expect(pad.width).toBe(343);
  expect(pad.paddingHorizontal ?? 0).toBe(0);
});

it('keeps their own margins on the React Native page', async () => {
  await render(<AdhkarCard />);
  expect(box(screen.getByTestId('adhkar-card-row').parent!)).toEqual({ paddingHorizontal: 20 });
});

// The native button draws `systemImage` only beside a text label; without one it was an empty circle.
it('draws the sliders inside the Settings button', async () => {
  await render(<SettingsToolbarButton />);
  expect(screen.getByTestId('native-image').props.systemName).toBe('slider.horizontal.3');
  expect(screen.getByTestId('native-button').props.systemImage).toBeUndefined();
});
