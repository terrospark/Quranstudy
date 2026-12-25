import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { I18nManager } from 'react-native';
import { useThemeSettings } from '../../../theme/settings';
import { HeroBackdrop, starPath } from '../HeroBackdrop';

it('draws the eight-point star as one closed outline of sixteen points', () => {
  const d = starPath(0, 0, 10);
  expect(d.startsWith('M0.00,-10.00')).toBe(true);
  expect(d.endsWith('Z')).toBe(true);
  expect(d.split('L')).toHaveLength(16);
});

it('is decoration only: no touches and hidden from screen readers', async () => {
  await render(<HeroBackdrop fill="#23389A" ink="#FFFFFF" metal="#C5A266" />);
  const layer = screen.getByTestId('hero-backdrop', { includeHiddenElements: true });
  expect(layer.props.pointerEvents).toBe('none');
  expect(layer.props.importantForAccessibility).toBe('no-hide-descendants');
});

it('has the polished rim only where a radius is given, and not under Reduce Glass', async () => {
  const rim = () => screen.queryByTestId('hero-rim', { includeHiddenElements: true });
  const view = await render(<HeroBackdrop fill="#23389A" ink="#FFFFFF" metal="#C5A266" />);
  expect(rim()).toBeNull();
  await view.rerender(<HeroBackdrop fill="#23389A" ink="#FFFFFF" metal="#C5A266" rim={28} />);
  expect(rim()).toBeTruthy();
  await act(async () => useThemeSettings.setState({ reduceGlass: true }));
  expect(rim()).toBeNull();
  await act(async () => useThemeSettings.setState({ reduceGlass: false }));
});

it('keeps its glow away from the words in Arabic, where they start on the right', async () => {
  const glow = () => JSON.stringify(screen.toJSON()).match(/"name":"glow"[^}]*?"cx":"(\d+%)"|"cx":"(\d+%)"[^}]*?"name":"glow"/)?.slice(1).find(Boolean);
  const rtl = jest.replaceProperty(I18nManager, 'isRTL', false);
  const view = await render(<HeroBackdrop fill="#23389A" ink="#FFFFFF" metal="#C5A266" />);
  expect(glow()).toBe('100%');
  rtl.replaceValue(true);
  await view.rerender(<HeroBackdrop fill="#23389A" ink="#FFFFFF" metal="#C5A266" rim={28} />);
  expect(glow()).toBe('0%');
  rtl.restore();
});

it('glazes only the portion card, and leaves it plain under Reduce Glass', async () => {
  const seen = (id: string) => screen.queryByTestId(id, { includeHiddenElements: true });
  const lay = () => fireEvent(screen.getByTestId('hero-backdrop', { includeHiddenElements: true }), 'layout', { nativeEvent: { layout: { width: 340, height: 150 } } });
  const view = await render(<HeroBackdrop fill="#23389A" ink="#FFFFFF" metal="#C5A266" />);
  await lay();
  expect(seen('hero-crescent')).toBeNull();
  await view.rerender(<HeroBackdrop fill="#23389A" ink="#FFFFFF" metal="#C5A266" rim={28} lit />);
  expect(seen('hero-crescent')).toBeTruthy();
  expect(seen('hero-glint')).toBeTruthy();
  await act(async () => useThemeSettings.setState({ reduceGlass: true }));
  expect(seen('hero-crescent')).toBeNull();
  expect(seen('hero-glint')).toBeNull();
  await act(async () => useThemeSettings.setState({ reduceGlass: false }));
});
