import { renderHook, act } from '@testing-library/react-native';
import { AccessibilityInfo, Platform, useColorScheme } from 'react-native';
import { useJariya } from '../theme';
import { migrateTheme, useThemeSettings } from '../settings';
import { palette } from '../palettes';
import { resetA11yForTests } from '../../ui/a11y';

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
  let listeners: Record<string, (enabled: boolean) => void>;
  let optionalDescriptors: Record<string, PropertyDescriptor | undefined>;

  beforeEach(() => {
    resetA11yForTests();
    listeners = {};
    optionalDescriptors = {};
    for (const key of ['isBoldTextEnabled', 'isDarkerSystemColorsEnabled', 'isHighTextContrastEnabled']) {
      optionalDescriptors[key] = Object.getOwnPropertyDescriptor(AccessibilityInfo, key);
      Reflect.deleteProperty(AccessibilityInfo, key);
    }
  });

  afterEach(async () => {
    resetA11yForTests();
    jest.restoreAllMocks();
    for (const [key, descriptor] of Object.entries(optionalDescriptors)) {
      if (descriptor) Object.defineProperty(AccessibilityInfo, key, descriptor);
      else Reflect.deleteProperty(AccessibilityInfo, key);
    }
    await resetTheme();
  });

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

  it('updates font and palette tokens from Bold Text and Increase Contrast preferences', async () => {
    const boldRead = jest.fn().mockResolvedValue(false);
    const contrastRead = jest.fn().mockResolvedValue(false);
    Object.defineProperty(AccessibilityInfo, 'isBoldTextEnabled', { configurable: true, value: boldRead });
    const contrastName = Platform.OS === 'ios' ? 'isDarkerSystemColorsEnabled' : 'isHighTextContrastEnabled';
    const contrastEvent = Platform.OS === 'ios' ? 'darkerSystemColorsChanged' : 'highTextContrastChanged';
    Object.defineProperty(AccessibilityInfo, contrastName, { configurable: true, value: contrastRead });
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((name: string, listener: (enabled: boolean) => void) => {
      listeners[name] = listener;
      return { remove: jest.fn() };
    }) as never);

    const { result } = await renderHook(() => useJariya());
    await act(async () => {});
    expect(result.current.fonts.ui).toBe('Inter-Regular');
    expect(result.current.highContrast).toBe(false);

    await act(async () => {
      listeners.boldTextChanged(true);
      listeners[contrastEvent](true);
    });
    // UI tokens stay logical names (the text seam steps their weight); the reading serif swaps to its bold.
    expect(result.current.fonts.ui).toBe('Inter-Regular');
    expect(result.current.fonts.reading).toBe('CrimsonPro-SemiBold');
    expect(result.current.highContrast).toBe(true);
    expect(result.current.muted).toBe(result.current.soft);
    expect(result.current.outline).toBe(result.current.ink);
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

describe('paper default', () => {
  it('migrates legacy Sand to Paper and preserves alternate themes', () => {
    expect(migrateTheme({ family: 'noor' }, 1)).toEqual({ family: 'paper' });
    expect(migrateTheme({ family: 'noor' }, 0)).toEqual({ family: 'paper' });
    expect(migrateTheme({ family: 'sand' }, 2)).toEqual({ family: 'paper' });
    expect(migrateTheme({ family: 'noor' }, 2)).toEqual({ family: 'noor' });
    const options = useThemeSettings.persist.getOptions();
    expect(options.version).toBe(3);
    expect(options.migrate?.({ family: 'sand' }, 2)).toEqual({ family: 'paper' });
    expect(options.migrate?.({ family: 'nightGold' }, 2)).toEqual({ family: 'nightGold' });
    expect(options.migrate?.({ family: 'madinah' }, 2)).toEqual({ family: 'paper' });
  });

  it('safely handles unknown or invalid families in palette()', () => {
    // Should never throw Cannot read property 'light' of undefined
    expect(() => palette('madinah' as any, false)).not.toThrow();
    expect(() => palette('unknown' as any, true)).not.toThrow();
    expect(palette('madinah' as any, false)).toEqual(palette('lapis' as any, false));
  });

  it('the default theme is sand', () => {
    let fresh: typeof useThemeSettings | undefined;
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      fresh = require('../settings').useThemeSettings;
    });
    expect(fresh?.getInitialState().family).toBe('paper');
  });
});
