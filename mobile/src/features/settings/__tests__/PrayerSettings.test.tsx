import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { PrayerSettingsPanel } from '../PrayerSettings';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('../../prayer/location', () => ({
  usePrayerLocation: () => ({ status: 'idle', request: jest.fn() }),
}));

jest.mock('../../prayer/usePrayerNotificationSync', () => ({
  usePrayerNotificationSync: jest.fn(),
}));

it('keeps the prayer reminders switch row within its host width', async () => {
  await render(<PrayerSettingsPanel />);

  const row = screen.getByTestId('prayer-reminders-row');
  expect(StyleSheet.flatten(row.props.style)).toEqual(expect.objectContaining({
    width: '100%',
    paddingHorizontal: 16,
  }));
  expect(screen.getByLabelText('Prayer reminders')).toBeTruthy();
});
