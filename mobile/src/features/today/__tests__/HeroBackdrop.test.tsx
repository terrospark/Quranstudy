import { act, render, screen } from '@testing-library/react-native';
import { useThemeSettings } from '../../../theme/settings';
import { HeroBackdrop, starPath } from '../HeroBackdrop';

it('draws the eight-point star as one closed outline of sixteen points', () => {
  const d = starPath(0, 0, 10);
  expect(d.startsWith('M0.00,-10.00')).toBe(true);
  expect(d.endsWith('Z')).toBe(true);
  expect(d.split('L')).toHaveLength(16);
});

it('is decoration only: no touches and hidden from screen readers', async () => {
  await render(<HeroBackdrop ink="#FFFFFF" metal="#C5A266" />);
  const layer = screen.getByTestId('hero-backdrop', { includeHiddenElements: true });
  expect(layer.props.pointerEvents).toBe('none');
  expect(layer.props.importantForAccessibility).toBe('no-hide-descendants');
});

it('has the polished rim only where a radius is given, and not under Reduce Glass', async () => {
  const rim = () => screen.queryByTestId('hero-rim', { includeHiddenElements: true });
  const view = await render(<HeroBackdrop ink="#FFFFFF" metal="#C5A266" />);
  expect(rim()).toBeNull();
  await view.rerender(<HeroBackdrop ink="#FFFFFF" metal="#C5A266" rim={28} />);
  expect(rim()).toBeTruthy();
  await act(async () => useThemeSettings.setState({ reduceGlass: true }));
  expect(rim()).toBeNull();
  await act(async () => useThemeSettings.setState({ reduceGlass: false }));
});
