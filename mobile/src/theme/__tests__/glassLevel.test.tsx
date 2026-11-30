import { renderHook } from '@testing-library/react-native';
import { blurIntensity } from '../../ui/Glass';
import { useDecorStrength, useGlassOn } from '../../ui/a11y';
import { useThemeSettings } from '../settings';

afterEach(() => useThemeSettings.getState().setGlass('balanced'));

it('keeps Reduce glass in step with the Glass level', () => {
  const s = () => useThemeSettings.getState();
  s().setGlass('minimal');
  expect(s().reduceGlass).toBe(true);
  s().setGlass('immersive');
  expect(s().reduceGlass).toBe(false);
  s().setReduceGlass(true);
  expect(s().glass).toBe('minimal');
  s().setGlass('bogus' as never);
  expect(s().glass).toBe('balanced');
});

it('reads a setting saved before the levels: Reduce glass on becomes Minimal', async () => {
  const merge = useThemeSettings.persist.getOptions().merge!;
  const current = useThemeSettings.getState();
  expect(merge({ reduceGlass: true }, current)).toMatchObject({ glass: 'minimal', reduceGlass: true });
  expect(merge({ reduceGlass: false }, current)).toMatchObject({ glass: 'balanced', reduceGlass: false });
  expect(merge({ glass: 'immersive' }, current)).toMatchObject({ glass: 'immersive', reduceGlass: false });
});

it('frosts deeper when Immersive, never past the blur cap', () => {
  expect(blurIntensity('card', 'balanced')).toBe(55);
  expect(blurIntensity('card', 'immersive')).toBe(72);
  expect(blurIntensity('sheet', 'immersive')).toBe(100);
  expect(blurIntensity('bar', 'minimal')).toBe(60);
});

it('draws decoration at each level, and none at Minimal', async () => {
  const strength = async () => (await renderHook(() => useDecorStrength())).result.current;
  expect(await strength()).toBe(1);
  useThemeSettings.getState().setGlass('immersive');
  expect(await strength()).toBeGreaterThan(1);
  useThemeSettings.getState().setGlass('minimal');
  expect(await strength()).toBe(0);
  expect((await renderHook(() => useGlassOn())).result.current).toBe(false);
});
