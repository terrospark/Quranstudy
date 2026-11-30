import { render, screen } from '@testing-library/react-native';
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
