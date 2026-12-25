import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { useAccessibilityPrefs, useDecorStrength, useGlassOn } from '../../../../ui/a11y';
import { GlassHost } from '../GlassHost';

jest.mock('../../../../ui/a11y', () => ({
  ...jest.requireActual('../../../../ui/a11y'),
  useAccessibilityPrefs: jest.fn(),
  useDecorStrength: jest.fn(),
  useGlassOn: jest.fn(),
}));

const setup = async (glass: boolean, strength: number, increaseContrast: boolean) => {
  (useGlassOn as jest.Mock).mockReturnValue(glass);
  (useDecorStrength as jest.Mock).mockReturnValue(strength);
  (useAccessibilityPrefs as jest.Mock).mockReturnValue({ increaseContrast });
  await render(
    <GlassHost height={52} radius={26} tint="#123456" revealed hiddenOffset={-60} testID="bar"><Text>x</Text></GlassHost>,
  );
  return JSON.stringify(screen.toJSON());
};

test('the Mushaf bars catch the light along their edge', async () => {
  expect(await setup(true, 1, false)).toContain('strokeBorder');
});

test.each([
  ['glass is reduced', false, 1, false],
  ['decoration is off', true, 0, false],
  ['Increase Contrast is on', true, 1, true],
])('no edge light when %s', async (_name, glass, strength, contrast) => {
  expect(await setup(glass, strength, contrast)).not.toContain('strokeBorder');
});
