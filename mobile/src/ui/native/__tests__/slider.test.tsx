import { AccessibilityInfo, I18nManager, Platform } from 'react-native';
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

  describe('the bar on Android', () => {
    const at = (pageX: number, pageY = 0) => ({ nativeEvent: { pageX, pageY } });
    // 324 wide less a 24 knob leaves 300 for the 1.5 between 0.5 and 2: 50 a step.
    const draw = async (onChange: jest.Mock) => {
      setOS('android');
      await render(<Slider {...props} value={1} onChange={onChange} />);
      await fireEvent(screen.getByTestId('slider-track'), 'layout', { nativeEvent: { layout: { width: 324 } } });
      return screen.getByTestId('slider-track');
    };

    it('a drag moves the value from where it is, once for each step', async () => {
      const onChange = jest.fn();
      const track = await draw(onChange);
      await fireEvent(track, 'touchStart', at(100));
      await fireEvent(track, 'responderMove', at(110));
      expect(onChange).not.toHaveBeenCalled();
      await fireEvent(track, 'responderMove', at(150));
      await fireEvent(track, 'responderMove', at(155));
      expect(onChange.mock.calls).toEqual([[1.25]]);
      await fireEvent(track, 'responderMove', at(900));
      expect(onChange).toHaveBeenLastCalledWith(2);
      await fireEvent(track, 'responderMove', at(-900));
      expect(onChange).toHaveBeenLastCalledWith(0.5);
    });

    it('takes the finger only once it goes sideways, so the page still scrolls', async () => {
      const track = await draw(jest.fn());
      await fireEvent(track, 'touchStart', at(100, 100));
      expect(track.props.onMoveShouldSetResponder(at(103, 100))).toBe(false);
      expect(track.props.onMoveShouldSetResponder(at(110, 140))).toBe(false);
      expect(track.props.onMoveShouldSetResponder(at(110, 102))).toBe(true);
    });

    it('drags the other way when the app reads right to left', async () => {
      const was = I18nManager.isRTL;
      I18nManager.isRTL = true;
      try {
        const onChange = jest.fn();
        const track = await draw(onChange);
        await fireEvent(track, 'touchStart', at(100));
        await fireEvent(track, 'responderMove', at(50));
        expect(onChange).toHaveBeenLastCalledWith(1.25);
      } finally {
        I18nManager.isRTL = was;
      }
    });
  });

  it('a screen reader can turn the fallback up and down', async () => {
    setOS('android');
    const onChange = jest.fn();
    await render(<Slider {...props} value={1} onChange={onChange} />);
    const slider = screen.getByRole('adjustable', { name: 'Playback speed' });
    await fireEvent(slider, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(onChange).toHaveBeenLastCalledWith(1.25);
    await fireEvent(slider, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    expect(onChange).toHaveBeenLastCalledWith(0.75);
  });
});
