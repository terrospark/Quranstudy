import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ReciteControls, type ReciteControlsProps } from '../ReciteControls';

let mockLiquid = false;
jest.mock('../../../../ui/native/liquidGlass', () => ({ liquidGlassAvailable: () => mockLiquid, useLiquidGlass: () => mockLiquid }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

const props = (over: Partial<ReciteControlsProps> = {}): ReciteControlsProps => ({
  status: 'Listening, ayah 9',
  listening: true,
  finished: false,
  canPeek: false,
  canStart: true,
  ayat: [
    { key: '2:8', label: '٨', state: 'done' },
    { key: '2:9', label: '٩', state: 'current' },
    { key: '2:10', label: '١٠', state: 'todo' },
  ],
  ink: '#1A140E',
  accent: '#8B6926',
  dark: false,
  reduced: false,
  onClose: jest.fn(),
  onStar: jest.fn(),
  onStyle: jest.fn(),
  onPeekIn: jest.fn(),
  onPeekOut: jest.fn(),
  onWatch: jest.fn(),
  ...over,
});

const show = (p: ReciteControlsProps) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ReciteControls {...p} />
    </SafeAreaProvider>,
  );

describe.each([false, true])('ReciteControls (liquid glass: %s)', (glass) => {
  beforeEach(() => {
    mockLiquid = glass;
  });

  it('names its buttons and reads the status politely', async () => {
    const p = props();
    await show(p);
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Mushaf style' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
    expect(p.onClose).toHaveBeenCalledTimes(1);
    expect(p.onStyle).toHaveBeenCalledTimes(1);
    expect(p.onStar).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('recite-status').props.accessibilityLiveRegion).toBe('polite');
    expect(screen.getByText('Listening, ayah 9')).toBeTruthy();
  });

  it('is not read out by a screen reader while hushed', async () => {
    await show(props({ hushed: true }));
    expect(screen.getByTestId('recite-status').props.accessibilityLiveRegion).toBe('none');
  });

  it('the star starts reciting when not listening', async () => {
    await show(props({ listening: false }));
    expect(screen.getByRole('button', { name: 'Start reciting' })).toBeTruthy();
  });

  it('offers a peek only while paused or stuck, and holds it while pressed', async () => {
    const p = props();
    const { rerender } = await show(p);
    expect(screen.queryByTestId('recite-peek')).toBeNull();
    const stuck = props({ canPeek: true });
    await rerender(
      <SafeAreaProvider initialMetrics={metrics}>
        <ReciteControls {...stuck} />
      </SafeAreaProvider>,
    );
    const peek = screen.getByRole('button', { name: 'Press and hold to peek' });
    await fireEvent(peek, 'pressIn');
    await fireEvent(peek, 'pressOut');
    expect(stuck.onPeekIn).toHaveBeenCalledTimes(1);
    expect(stuck.onPeekOut).toHaveBeenCalledTimes(1);
  });

  it('once finished, the dock offers the replay instead of the ayah marks', async () => {
    const p = props({ finished: true, listening: false, canPeek: true });
    await show(p);
    expect(screen.queryByTestId('recite-peek')).toBeNull();
    await fireEvent.press(screen.getByTestId('recite-watch'));
    expect(p.onWatch).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('١٠')).toBeNull();
  });
});

it('fifty ayat become one bar that keeps the current ayah and still reads out progress', async () => {
  const ayat = Array.from({ length: 50 }, (_, i) => ({
    key: `2:${i + 1}`,
    label: `n${i + 1}`,
    state: i < 10 ? ('done' as const) : i === 10 ? ('current' as const) : ('todo' as const),
  }));
  await show(props({ ayat }));
  const track = screen.getByTestId('recite-dock-ayat');
  await fireEvent(track, 'layout', { nativeEvent: { layout: { width: 208, height: 64, x: 0, y: 0 } } });
  expect(screen.getByTestId('recite-dock-bar', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryAllByTestId('recite-dock-bead', { includeHiddenElements: true })).toHaveLength(0);
  expect(screen.getByText('n11', { includeHiddenElements: true })).toBeTruthy();
  expect(track.props.accessibilityValue).toEqual({ min: 0, max: 50, now: 10 });
});
