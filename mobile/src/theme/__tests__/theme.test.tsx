import { renderHook, act } from '@testing-library/react-native';
import { useColorScheme } from 'react-native';
import { useJariya } from '../theme';
import { useThemeSettings } from '../settings';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: jest.fn(),
}));

const mockScheme = jest.mocked(useColorScheme);

describe('useJariya', () => {
  beforeEach(async () => {
    await act(async () => {
      useThemeSettings.setState({ family: 'noor', appearance: 'system', reduceGlass: false });
    });
  });

  it('follows the system scheme when appearance is system', async () => {
    mockScheme.mockReturnValue('light');
    const { result } = await renderHook(() => useJariya());
    expect(result.current.dark).toBe(false);
  });

  it('forces dark when appearance is dark', async () => {
    mockScheme.mockReturnValue('light');
    await act(async () => {
      useThemeSettings.getState().setAppearance('dark');
    });
    const { result } = await renderHook(() => useJariya());
    expect(result.current.dark).toBe(true);
  });
});

describe('persistence', () => {
  it('persists the family across a re-import', async () => {
    useThemeSettings.getState().setFamily('nightGold');
    await new Promise((r) => setTimeout(r, 0));
    let reloaded: typeof useThemeSettings | undefined;
    jest.isolateModules(() => {
      reloaded = require('../settings').useThemeSettings;
    });
    await new Promise((r) => setTimeout(r, 0));
    expect(reloaded?.getState().family).toBe('nightGold');
  });
});
