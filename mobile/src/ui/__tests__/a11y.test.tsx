import { Profiler } from 'react';
import { AccessibilityInfo, AppState, PixelRatio, Platform, StyleSheet, Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { AccessibleText } from '../AccessibleText';
import { hitSlopFor, resetA11yForTests, useAccessibilityPrefs, useA11y } from '../a11y';

jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

function Probe({ id }: { id: number }) {
  const { reduceMotion, reduceTransparency } = useA11y();
  return <Text>{`${id}:${reduceMotion}:${reduceTransparency}`}</Text>;
}

function PrefsProbe() {
  const { boldText, increaseContrast } = useAccessibilityPrefs();
  return <Text>{`${boldText}:${increaseContrast}`}</Text>;
}

let listeners: Record<string, (v: boolean) => void>;
const optionalInfo = AccessibilityInfo as unknown as Record<string, unknown>;
let priorOptionalMethods: Record<string, PropertyDescriptor | undefined>;
beforeEach(() => {
  resetA11yForTests();
  priorOptionalMethods = {};
  for (const key of ['isBoldTextEnabled', 'isDarkerSystemColorsEnabled', 'isHighTextContrastEnabled']) {
    priorOptionalMethods[key] = Object.getOwnPropertyDescriptor(AccessibilityInfo, key);
    Reflect.deleteProperty(AccessibilityInfo, key);
  }
  listeners = {};
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled').mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((name: string, cb: (v: boolean) => void) => {
    listeners[name] = cb;
    return { remove: jest.fn() };
  }) as never);
});
afterEach(() => {
  resetA11yForTests();
  for (const [key, descriptor] of Object.entries(priorOptionalMethods)) {
    if (descriptor) Object.defineProperty(AccessibilityInfo, key, descriptor);
    else Reflect.deleteProperty(AccessibilityInfo, key);
  }
  jest.restoreAllMocks();
});

describe('accessibility helpers', () => {
  it('adds only enough touch padding to reach 44 points', () => {
    expect(hitSlopFor(32)).toEqual({ top: 6, right: 6, bottom: 6, left: 6 });
    expect(hitSlopFor({ width: 32, height: 40 })).toEqual({ top: 2, right: 6, bottom: 2, left: 6 });
    expect(hitSlopFor({ width: 48, height: 44 })).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
  });

  it('leaves line heights to React Native, which already scales them with Dynamic Type', async () => {
    jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(3);
    await render(
      <>
        <AccessibleText maxFontSizeMultiplier={2} style={{ lineHeight: 20 }}>scaled</AccessibleText>
        <AccessibleText allowFontScaling={false} style={{ lineHeight: 20 }}>fixed</AccessibleText>
      </>,
    );
    expect(StyleSheet.flatten(screen.getByText('scaled').props.style)).toMatchObject({ lineHeight: 20 });
    expect(StyleSheet.flatten(screen.getByText('fixed').props.style)).toMatchObject({ lineHeight: 20 });
  });
});

describe('useA11y', () => {
  it('installs the AccessibilityInfo listeners once for many mounts', async () => {
    await render(
      <>
        {Array.from({ length: 20 }, (_, i) => (
          <Probe key={i} id={i} />
        ))}
      </>,
    );
    await act(async () => {});
    expect(AccessibilityInfo.addEventListener).toHaveBeenCalledTimes(2);
    expect(Object.keys(listeners).sort()).toEqual(['reduceMotionChanged', 'reduceTransparencyChanged']);
  });

  it('reads the system flags once for many mounts, and again when the app comes back', async () => {
    let onAppState: ((state: string) => void) | undefined;
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, cb: (state: string) => void) => {
      onAppState = cb;
      return { remove: jest.fn() };
    }) as never);
    const reads = () => (AccessibilityInfo.isReduceMotionEnabled as jest.Mock).mock.calls.length;
    await render(<Probe id={0} />);
    await act(async () => {});
    const afterFirst = reads();
    await render(
      <>
        {Array.from({ length: 20 }, (_, i) => (
          <Probe key={i} id={i} />
        ))}
        <PrefsProbe />
      </>,
    );
    await act(async () => {});
    expect(reads()).toBe(afterFirst);
    await act(async () => { onAppState?.('background'); });
    expect(reads()).toBe(afterFirst);
    await act(async () => { onAppState?.('active'); });
    expect(reads()).toBe(afterFirst + 1);
  });

  it('does not re-render a mounted component when the flags have not changed', async () => {
    let commits = 0;
    await render(
      <Profiler id="p" onRender={() => (commits += 1)}>
        <Probe id={1} />
      </Profiler>,
    );
    await act(async () => {});
    expect(screen.getByText('1:false:false')).toBeTruthy();
    expect(commits).toBe(1);
  });

  it('reads flags that were already on at mount', async () => {
    (AccessibilityInfo.isReduceMotionEnabled as jest.Mock).mockResolvedValue(true);
    await render(<Probe id={1} />);
    await act(async () => {});
    expect(screen.getByText('1:true:false')).toBeTruthy();
  });

  it('updates every consumer when reduceMotionChanged fires', async () => {
    await render(
      <>
        <Probe id={1} />
        <Probe id={2} />
      </>,
    );
    await act(async () => {});
    await act(async () => listeners.reduceMotionChanged(true));
    expect(screen.getByText('1:true:false')).toBeTruthy();
    expect(screen.getByText('2:true:false')).toBeTruthy();
    await act(async () => listeners.reduceTransparencyChanged(true));
    expect(screen.getByText('2:true:true')).toBeTruthy();
  });

  it('reads and subscribes to Bold Text and Increase Contrast when the platform exposes them', async () => {
    const boldRead = jest.fn().mockResolvedValue(true);
    const contrastRead = jest.fn().mockResolvedValue(true);
    Object.defineProperty(AccessibilityInfo, 'isBoldTextEnabled', { configurable: true, value: boldRead });
    const contrastName = Platform.OS === 'ios' ? 'isDarkerSystemColorsEnabled' : 'isHighTextContrastEnabled';
    const contrastEvent = Platform.OS === 'ios' ? 'darkerSystemColorsChanged' : 'highTextContrastChanged';
    Object.defineProperty(AccessibilityInfo, contrastName, { configurable: true, value: contrastRead });

    await render(<PrefsProbe />);
    await act(async () => {});
    expect(boldRead).toHaveBeenCalled();
    expect(contrastRead).toHaveBeenCalled();
    expect(screen.getByText('true:true')).toBeTruthy();
    expect(listeners.boldTextChanged).toBeDefined();
    expect(listeners[contrastEvent]).toBeDefined();

    await act(async () => {
      listeners.boldTextChanged(false);
      listeners[contrastEvent](false);
    });
    expect(screen.getByText('false:false')).toBeTruthy();
  });
});
