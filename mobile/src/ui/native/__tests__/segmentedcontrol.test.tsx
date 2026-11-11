import { AccessibilityInfo, Platform, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SegmentedControl } from '../SegmentedControl';
import { haptics } from '../../../haptics';
import { type as font } from '../../../theme/type';

jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(() => Promise.resolve()) } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const three = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Beta' },
  { value: 'c', label: 'Gamma' },
] as const;
const four = [...three, { value: 'd', label: 'Delta' }] as const;

const originalOS = Platform.OS;
function setOS(os: 'ios' | 'android') {
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
}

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

describe('SegmentedControl', () => {
  it('iOS renders a SwiftUI segmented Picker inside a Host and reports selection', async () => {
    setOS('ios');
    const onChange = jest.fn();
    await render(<SegmentedControl options={three} value="a" onChange={onChange} label="Mode" />);
    expect(screen.getByTestId('swiftui-host')).toBeTruthy();
    const beta = screen.getByRole('radio', { name: 'Beta' });
    expect(beta.props.accessibilityState.selected).toBe(false);
    expect(screen.getByRole('radio', { name: 'Alpha' }).props.accessibilityState.selected).toBe(true);
    await fireEvent.press(beta);
    expect(onChange).toHaveBeenCalledWith('b');
    const group = screen.getByTestId('swiftui-picker');
    expect(group.props.modifiers).toContainEqual({ $type: 'pickerStyle', params: ['segmented'] });
    const text = screen.getByText('Beta');
    expect(text.props.modifiers).toContainEqual({
      $type: 'font',
      params: [{ family: font.uiMedium, textStyle: 'body' }],
    });
  });

  it('iOS gives the Host the app colour scheme, not the system one', async () => {
    setOS('ios');
    await render(<SegmentedControl options={three} value="a" onChange={jest.fn()} label="Mode" />);
    expect(screen.getByTestId('swiftui-host').props.colorScheme).toBe('light');
  });

  it('iOS keeps the group label for screen readers', async () => {
    setOS('ios');
    await render(<SegmentedControl options={three} value="a" onChange={jest.fn()} label="Mode" hideLabel />);
    expect(screen.getByTestId('swiftui-picker').props.accessibilityLabel).toBe('Mode');
  });

  it('Android renders the SegmentedPill for three options with 44 pt targets', async () => {
    setOS('android');
    await render(<SegmentedControl options={three} value="a" onChange={jest.fn()} label="Mode" />);
    expect(screen.getByTestId('segmented-pill')).toBeTruthy();
    const radio = screen.getByRole('radio', { name: 'Beta' });
    expect(StyleSheet.flatten(radio.props.style).minHeight).toBeGreaterThanOrEqual(44);
  });

  it('Android renders the grid for four options', async () => {
    setOS('android');
    await render(<SegmentedControl options={four} value="a" onChange={jest.fn()} label="Mode" />);
    expect(screen.getByTestId('segmented-grid')).toBeTruthy();
  });

  it('selecting a new value fires a selection haptic; re-selecting does not', async () => {
    setOS('ios');
    await render(<SegmentedControl options={three} value="a" onChange={jest.fn()} label="Mode" />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Alpha' }));
    expect(haptics.select).not.toHaveBeenCalled();
    await act(async () => {
      await fireEvent.press(screen.getByRole('radio', { name: 'Beta' }));
    });
    expect(haptics.select).toHaveBeenCalledTimes(1);
  });

  it('Android fires the selection haptic exactly once per new selection', async () => {
    setOS('android');
    await render(<SegmentedControl options={three} value="a" onChange={jest.fn()} label="Mode" />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Beta' }));
    expect(haptics.select).toHaveBeenCalledTimes(1);
  });
});
