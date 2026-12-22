import { fireEvent, render, screen } from '@testing-library/react-native';
import { PrayerSettingsPanel } from '../PrayerSettings';
import { copy } from '../../../copy';
import { resolvePrayerLocation } from '../../prayer/resolveLocation';
import { usePrayerSettings } from '../../prayer/settings';
import { settingsText } from '../settingsText';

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

describe('PrayerSettingsPanel', () => {
  it('names the place the times are really for when the phone gives no location', async () => {
    usePrayerSettings.setState({ cityId: 'london', useDeviceLocation: true });
    const options = new Intl.DateTimeFormat().resolvedOptions();
    const zone = jest.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ ...options, timeZone: 'Asia/Dubai' });
    try {
      const place = resolvePrayerLocation({ cityId: 'london', useDeviceLocation: true }, null);
      expect(place.name).not.toContain('London');
      await render(<PrayerSettingsPanel />);
      expect(screen.getByText(place.name)).toBeTruthy();
      expect(screen.getByText(copy.prayerLocationFallback(place.name))).toBeTruthy();
      expect(screen.getByText(copy.prayerLocationUnavailable(place.name))).toBeTruthy();
      expect(screen.queryByText(/London/)).toBeNull();
    } finally {
      zone.mockRestore();
      usePrayerSettings.setState({ useDeviceLocation: false });
    }
  });

  it('searches cities in place and picks one', async () => {
    usePrayerSettings.getState().setCity('london');
    await render(<PrayerSettingsPanel />);
    expect(screen.queryByTestId('prayer-city-search')).toBeNull();
    await fireEvent.press(screen.getByTestId('settings-row-prayer-city'));
    await fireEvent.changeText(screen.getByTestId('prayer-city-query'), 'zzzz');
    expect(screen.getByText(settingsText.citySearchEmpty)).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('prayer-city-query'), 'mecca');
    await fireEvent.press(screen.getByTestId('prayer-city-mecca'));
    expect(usePrayerSettings.getState().cityId).toBe('mecca');
    expect(screen.queryByTestId('prayer-city-search')).toBeNull();
  });

  it('sets method, Asr and Hijri with pill chips', async () => {
    await render(<PrayerSettingsPanel />);
    await fireEvent.press(screen.getByTestId('prayer-asr-hanafi'));
    expect(usePrayerSettings.getState().asrSchool).toBe('hanafi');
    await fireEvent.press(screen.getByTestId('prayer-method-karachi'));
    expect(usePrayerSettings.getState().method).toBe('karachi');
    await fireEvent.press(screen.getByTestId('prayer-hijri-1'));
    expect(usePrayerSettings.getState().hijriAdjustment).toBe(1);
  });
});
