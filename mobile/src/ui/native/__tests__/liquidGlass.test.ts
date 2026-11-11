import { Platform } from 'react-native';
import { renderHook } from '@testing-library/react-native';
import { isLiquidGlassAvailable } from 'expo-glass-effect';
import { liquidGlassAvailable, useLiquidGlass } from '../liquidGlass';
import { useGlassOn } from '../../a11y';

jest.mock('../../a11y', () => ({ useGlassOn: jest.fn(() => true) }));

const available = jest.mocked(isLiquidGlassAvailable);
const originalOS = Platform.OS;

function setOS(os: 'ios' | 'android') {
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
}

afterEach(() => {
  available.mockReturnValue(false);
  jest.mocked(useGlassOn).mockReturnValue(true);
  Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOS, writable: true });
});

describe('liquidGlassAvailable', () => {
  it('is false when expo-glass-effect says no', () => {
    setOS('ios');
    expect(liquidGlassAvailable()).toBe(false);
  });

  it('is true only on iOS when expo-glass-effect says yes', () => {
    available.mockReturnValue(true);
    setOS('ios');
    expect(liquidGlassAvailable()).toBe(true);
    setOS('android');
    expect(liquidGlassAvailable()).toBe(false);
  });
});

describe('useLiquidGlass', () => {
  it('is false while glass is reduced even when available', async () => {
    available.mockReturnValue(true);
    setOS('ios');
    jest.mocked(useGlassOn).mockReturnValue(false);
    const { result } = await renderHook(() => useLiquidGlass());
    expect(result.current).toBe(false);
  });
});
