import { renderHook, act } from '@testing-library/react-native';
import { useColorScheme } from 'react-native';
import { useJariya } from '../theme';
import { migrateTheme, useThemeSettings } from '../settings';
import { palette } from '../palettes';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: jest.fn(),
}));

const mockScheme = jest.mocked(useColorScheme);

const resetTheme = () =>
  act(async () => {
    useThemeSettings.setState({ family: 'noor', appearance: 'system', reduceGlass: false });
  });

describe('useJariya', () => {
  beforeEach(resetTheme);
  afterEach(resetTheme);

  it('returns a stable palette identity across renders', async () => {
    mockScheme.mockReturnValue('dark');
    const { result, rerender } = await renderHook(() => useJariya());
    const first = result.current;
    await rerender({});
    expect(result.current).toBe(first);
    expect(palette('noor', true)).toBe(palette('noor', true));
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
  afterEach(resetTheme);

  it('persists the family across a re-import', async () => {
    useThemeSettings.getState().setFamily('nightGold');
    await new Promise((r) => setTimeout(r, 0));
    let reloaded: typeof useThemeSettings | undefined;
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      reloaded = require('../settings').useThemeSettings;
    });
    await new Promise((r) => setTimeout(r, 0));
    expect(reloaded?.getState().family).toBe('nightGold');
  });
});

describe('sand default', () => {
  it('migrates a stored noor theme to sand once, then keeps later choices', () => {
    expect(migrateTheme({ family: 'noor' }, 1)).toEqual({ family: 'sand' });
    expect(migrateTheme({ family: 'noor' }, 0)).toEqual({ family: 'sand' });
    expect(migrateTheme({ family: 'noor' }, 2)).toEqual({ family: 'noor' });
    const options = useThemeSettings.persist.getOptions();
    expect(options.version).toBe(2);
    expect(options.migrate?.({ family: 'nightGold' }, 1)).toEqual({ family: 'sand' });
  });

  it('the default theme is sand', () => {
    let fresh: typeof useThemeSettings | undefined;
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      fresh = require('../settings').useThemeSettings;
    });
    expect(fresh?.getInitialState().family).toBe('sand');
  });
});
