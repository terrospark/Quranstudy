import { Platform } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { contrast } from '../../theme/contrast';
import { palette } from '../../theme/palettes';
import { ThemedSwitch } from '../ThemedSwitch';

let mockJ = palette('lapis', false, false, '#2E7D4F');
jest.mock('../../theme/theme', () => ({ useJariya: () => mockJ }));

const originalOS = Platform.OS;
afterEach(() => Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOS, writable: true }));

it.each([
  ['android', true, mockJ.card],
  ['android', false, mockJ.muted],
  ['ios', true, undefined],
] as const)('on %s (on: %s) nothing keeps a colour of its own', async (os, value, knob) => {
  Object.defineProperty(Platform, 'OS', { configurable: true, value: os, writable: true });
  await render(<ThemedSwitch testID="s" value={value} />);
  const { props } = screen.getByTestId('s');
  const track = os === 'ios' ? props.onTintColor : props.trackColorForTrue;
  expect(track ?? props.trackColor?.true).toBe(mockJ.accent);
  if (knob) expect(props.thumbTintColor ?? props.thumbColor).toBe(knob);
  else expect(props.thumbTintColor ?? props.thumbColor ?? undefined).toBeUndefined();
});

it('shows its knob against a dark card', async () => {
  const light = mockJ;
  mockJ = palette('lapis', true, false, '#2E7D4F');
  Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android', writable: true });
  await render(<ThemedSwitch testID="s" value />);
  const { props } = screen.getByTestId('s');
  expect(contrast(props.thumbTintColor ?? props.thumbColor, mockJ.card)).toBeGreaterThanOrEqual(3);
  mockJ = light;
});

it.each(['android', 'ios'] as const)('stands its knob off the track on a dark page (%s)', async (os) => {
  const light = mockJ;
  Object.defineProperty(Platform, 'OS', { configurable: true, value: os, writable: true });
  for (const colour of ['#23389A', '#2E7D4F', '#FFFF00', '#FFFFFF']) {
    mockJ = palette('lapis', true, false, colour);
    const view = await render(<ThemedSwitch testID="s" value />);
    const { props } = screen.getByTestId('s');
    const track = os === 'ios' ? props.onTintColor : (props.trackColorForTrue ?? props.trackColor?.true);
    const knob = os === 'ios' ? '#FFFFFF' : (props.thumbTintColor ?? props.thumbColor);
    expect({ colour, ok: contrast(knob, track) >= 2.99 }).toEqual({ colour, ok: true });
    await view.unmount();
  }
  mockJ = light;
});
