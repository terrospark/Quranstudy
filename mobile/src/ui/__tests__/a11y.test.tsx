import { Profiler } from 'react';
import { AccessibilityInfo, Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { resetA11yForTests, useA11y } from '../a11y';

jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

function Probe({ id }: { id: number }) {
  const { reduceMotion, reduceTransparency } = useA11y();
  return <Text>{`${id}:${reduceMotion}:${reduceTransparency}`}</Text>;
}

let listeners: Record<string, (v: boolean) => void>;
beforeEach(() => {
  resetA11yForTests();
  listeners = {};
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled').mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((name: string, cb: (v: boolean) => void) => {
    listeners[name] = cb;
    return { remove: jest.fn() };
  }) as never);
});
afterEach(() => jest.restoreAllMocks());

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
});
