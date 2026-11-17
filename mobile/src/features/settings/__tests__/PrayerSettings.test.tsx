import { fireEvent, render, screen } from '@testing-library/react-native';
import { PrayerSettingsPanel } from '../PrayerSettings';
import { usePrayerSettings } from '../../prayer/settings';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../prayer/location', () => ({
  usePrayerLocation: () => ({ status: 'unavailable', request: jest.fn() }),
}));
jest.mock('../../prayer/usePrayerNotificationSync', () => ({ usePrayerNotificationSync: jest.fn() }));

describe('PrayerSettingsPanel colours', () => {
  beforeEach(() => {
    usePrayerSettings.setState({
      colours: {
        accent: { h: 20, s: 0.5, b: 0.7 },
        highlight: { h: 120, s: 0.3, b: 0.8 },
        text: { h: 220, s: 0.4, b: 0.6 },
      },
    });
  });

  afterEach(() => {
    usePrayerSettings.setState({
      colours: { accent: null, highlight: null, text: null },
    });
  });

  it('renders controls for all three colour groups and Reset all clears the stored colours', async () => {
    await render(<PrayerSettingsPanel />);

    expect(screen.getByText('Accent')).toBeTruthy();
    expect(screen.getByText('Highlight')).toBeTruthy();
    expect(screen.getByText('Text')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Reset all' }));

    expect(usePrayerSettings.getState().colours).toEqual({ accent: null, highlight: null, text: null });
  });
});
