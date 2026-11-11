import { Appearance } from 'react-native';
import { act, render } from '@testing-library/react-native';
import { useAppearanceSync } from '../appearanceSync';
import { useThemeSettings } from '../settings';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

function Probe() {
  useAppearanceSync();
  return null;
}

let spy: jest.SpyInstance;
beforeEach(() => {
  spy = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

it('pushes a dark Mode to the native chrome', async () => {
  useThemeSettings.setState({ appearance: 'dark' });
  await render(<Probe />);
  expect(spy).toHaveBeenLastCalledWith('dark');
});

it('hands the system scheme back with unspecified for Match system', async () => {
  useThemeSettings.setState({ appearance: 'system' });
  await render(<Probe />);
  expect(spy).toHaveBeenLastCalledWith('unspecified');
});

it('calls again when the setting changes', async () => {
  useThemeSettings.setState({ appearance: 'light' });
  await render(<Probe />);
  expect(spy).toHaveBeenLastCalledWith('light');
  await act(async () => useThemeSettings.setState({ appearance: 'dark' }));
  expect(spy).toHaveBeenLastCalledWith('dark');
});
