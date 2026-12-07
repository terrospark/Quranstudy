import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SettingsSwift } from '../../../screens/settings/SettingsSwift';
import { usePrayerSettings } from '../../prayer/settings';
import { hexToHsb } from '../../prayer/colours';
import { palette } from '../../../theme/palettes';
import { useThemeSettings } from '../../../theme/settings';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../../api/queries', () => ({
  useActiveLearnerId: () => null,
  useMe: () => ({ data: undefined }),
  useReciters: () => ({ data: [] }),
}));
jest.mock('../../../api/reading', () => ({
  useReadingStats: () => ({ data: undefined }),
}));
jest.mock('../../prayer/location', () => ({
  usePrayerLocation: () => ({ status: 'unavailable', request: jest.fn() }),
}));
jest.mock('../../prayer/usePrayerNotificationSync', () => ({ usePrayerNotificationSync: jest.fn() }));

const renderSettings = () =>
  render(
    <SafeAreaProvider initialMetrics={{
      frame: { x: 0, y: 0, width: 390, height: 844 },
      insets: { top: 0, bottom: 34, left: 0, right: 0 },
    }}>
      <SettingsSwift />
    </SafeAreaProvider>,
  );

describe('SettingsSwift prayer colours', () => {
  beforeEach(() => {
    useThemeSettings.setState({ family: 'paper', appearance: 'light' });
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

  it('renders three slot groups with direct SwiftUI sliders rather than nested RN slider hosts', async () => {
    await renderSettings();

    expect(screen.getByText('Accent')).toBeTruthy();
    expect(screen.getByText('Highlight')).toBeTruthy();
    expect(screen.getByText('Text')).toBeTruthy();
    expect(screen.getAllByRole('adjustable')).toHaveLength(9);
    expect(screen.queryByTestId('swiftui-host')).toBeNull();
  });

  it('stores the updated HSB when a SwiftUI slider moves', async () => {
    const originalSetColour = usePrayerSettings.getState().setColour;
    const setColour = jest.fn(originalSetColour);
    usePrayerSettings.setState({ setColour });

    await renderSettings();
    await fireEvent(screen.getByRole('adjustable', { name: 'Accent Hue' }), 'valueChange', 45);

    expect(setColour).toHaveBeenCalledWith('accent', { h: 45, s: 0.5, b: 0.7 });
  });

  it('resets a slot to its theme default and Reset all clears every custom colour', async () => {
    await renderSettings();

    await fireEvent.press(screen.getByRole('button', { name: 'Reset Accent' }));
    expect(usePrayerSettings.getState().colours.accent).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Reset all' }));
    expect(usePrayerSettings.getState().colours).toEqual({ accent: null, highlight: null, text: null });
  });

  it('warns when the text colour has low contrast against the card', async () => {
    const card = palette('paper', false).card;
    usePrayerSettings.setState((state) => ({
      colours: { ...state.colours, text: hexToHsb(card) },
    }));

    await renderSettings();

    expect(screen.getByText('Low contrast')).toBeTruthy();
  });
});
