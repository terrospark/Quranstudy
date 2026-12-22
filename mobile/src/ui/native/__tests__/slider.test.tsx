import { AccessibilityInfo, Platform } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { haptics } from '../../../haptics';
import { Slider } from '../Slider';

jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(() => Promise.resolve()) } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const originalOS = Platform.OS;
function setOS(os: 'ios' | 'android') {
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
}
const fmt = (v: number) => `${v}×`;
const props = { label: 'Playback speed', min: 0.5, max: 2, step: 0.25, format: fmt };

beforeEach(() => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled').mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: jest.fn() });
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.mocked(haptics.select).mockClear();
  Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOS, writable: true });
});

describe('Slider', () => {
  it('iOS renders a SwiftUI slider that reports values snapped to the step', async () => {
    setOS('ios');
    const onChange = jest.fn();
    await render(<Slider {...props} value={1} onChange={onChange} />);
    expect(screen.getByTestId('swiftui-host')).toBeTruthy();
    const slider = screen.getByRole('adjustable', { name: 'Playback speed' });
    expect(slider.props.accessibilityValue).toEqual({ text: '1×' });
    await fireEvent(slider, 'valueChange', 1.3);
    expect(onChange).toHaveBeenCalledWith(1.25);
  });

  it('the fallback steps up and down and stops at both ends', async () => {
    setOS('android');
    const onChange = jest.fn();
    const { rerender } = await render(<Slider {...props} value={1} onChange={onChange} />);
    expect(screen.getByRole('adjustable', { name: 'Playback speed' }).props.accessibilityValue).toEqual({ text: '1×' });
    await fireEvent.press(screen.getByRole('button', { name: 'Increase Playback speed' }));
    expect(onChange).toHaveBeenLastCalledWith(1.25);
    await fireEvent.press(screen.getByRole('button', { name: 'Decrease Playback speed' }));
    expect(onChange).toHaveBeenLastCalledWith(0.75);
    onChange.mockClear();
    await rerender(<Slider {...props} value={2} onChange={onChange} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Increase Playback speed' }));
    expect(onChange).not.toHaveBeenCalled();
    await rerender(<Slider {...props} value={0.5} onChange={onChange} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Decrease Playback speed' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('the fallback keeps 44 pt buttons and a haptic on each step', async () => {
    setOS('android');
    await render(<Slider {...props} value={1} onChange={jest.fn()} />);
    const faster = screen.getByRole('button', { name: 'Increase Playback speed' });
    expect(faster.props.style).toEqual(expect.objectContaining({ minWidth: 44, minHeight: 44 }));
    await fireEvent.press(faster);
    expect(haptics.select).toHaveBeenCalled();
  });
});
