import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Profiler, useRef } from 'react';
import { Platform, ScrollView, StyleSheet, Text } from 'react-native';
import type { ReactTestRendererJSON } from 'react-test-renderer';
import { makeMutable } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LargeTitle, restoreOffset } from '../LargeTitle';

jest.mock('react-native-worklets', () => {
  const actual = jest.requireActual('react-native-worklets');
  return { ...actual, scheduleOnRN: jest.fn(actual.scheduleOnRN) };
});

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const wrap = (el: React.ReactElement) => (
  <SafeAreaProvider initialMetrics={{ frame, insets }}>{el}</SafeAreaProvider>
);

const scroll = (y: number) =>
  fireEvent.scroll(screen.getByTestId('large-title-scroll'), {
    nativeEvent: { contentOffset: { y } },
  });

it('collapses past 52 pt and exposes a single header', async () => {
  await render(wrap(<LargeTitle title="Today" />));
  expect(screen.queryByTestId('collapsed-title')).toBeNull();
  await act(async () => scroll(100));
  expect(screen.getByTestId('collapsed-title')).toBeTruthy();
  expect(screen.getAllByRole('header')).toHaveLength(1);
});

it('the scroll view adjusts its insets automatically', async () => {
  await render(wrap(<LargeTitle title="Today" />));
  expect(screen.getByTestId('large-title-scroll').props.contentInsetAdjustmentBehavior).toBe('automatic');
});

it('a background sits behind the scroll view', async () => {
  await render(wrap(<LargeTitle title="Today" background={<Text>sky</Text>} />));
  // The SafeAreaProvider's host view wraps the title's own root.
  const root = (screen.toJSON() as ReactTestRendererJSON).children![0] as ReactTestRendererJSON;
  const kids = root.children as ReactTestRendererJSON[];
  // The scroll view stays the root's first child, which is what the system tab bar tracks.
  expect(kids[0].props.testID).toBe('large-title-scroll');
  const bg = kids.find((c) => JSON.stringify(c.children).includes('sky'))!;
  expect(StyleSheet.flatten(bg.props.style)).toMatchObject({ position: 'absolute', zIndex: -1 });
  expect(root.props.collapsable).toBe(false);
});

it('shows the ripple loader only while refreshing', async () => {
  await render(wrap(<LargeTitle title="Today" />));
  expect(screen.queryByTestId('refresh-loader')).toBeNull();
  await screen.unmount();
  await render(wrap(<LargeTitle title="Today" refreshing />));
  expect(screen.getByTestId('refresh-loader')).toBeTruthy();
});

it('keeps the pinned content under the collapsed bar', async () => {
  await render(wrap(<LargeTitle title="Read" pinned={<Text>Switch</Text>} />));
  expect(screen.getAllByText('Switch')).toHaveLength(1);
  expect(screen.queryByTestId('pinned-collapsed')).toBeNull();
  await act(async () => scroll(100));
  expect(screen.getByTestId('pinned-collapsed')).toBeTruthy();
});

it('draws the top slot above the title and hides it once collapsed', async () => {
  await render(wrap(<LargeTitle title="Yusuf" top={<Text>‹ Back</Text>} />));
  // Text in tree order (the animated scroll view's props are circular, so no JSON.stringify).
  const texts: string[] = [];
  const walk = (n: unknown): void => {
    if (typeof n === 'string') texts.push(n);
    else if (Array.isArray(n)) n.forEach(walk);
    else if (n && typeof n === 'object' && 'children' in n) walk((n as { children: unknown }).children);
  };
  walk(screen.toJSON());
  const tree = texts.join('|');
  expect(tree.indexOf('‹ Back')).toBeGreaterThan(-1);
  expect(tree.indexOf('‹ Back')).toBeLessThan(tree.indexOf('Yusuf'));
  await act(async () => scroll(100));
  expect(screen.getByTestId('large-title-top', { includeHiddenElements: true }).props.accessibilityElementsHidden).toBe(true);
});

it('does not re-render on scroll until the collapse threshold', async () => {
  const renders: number[] = [];
  function Counted() {
    const count = useRef(0);
    count.current += 1;
    renders.push(count.current);
    return <Text>Body</Text>;
  }
  // Commits anywhere under LargeTitle, so its own re-renders count too.
  let commits = 0;
  await render(
    wrap(
      <Profiler id="lt" onRender={() => (commits += 1)}>
        <LargeTitle title="Today" scrollY={makeMutable(0)}>
          <Counted />
        </LargeTitle>
      </Profiler>,
    ),
  );
  (scheduleOnRN as jest.Mock).mockClear();
  const first = renders[renders.length - 1];
  const settled = commits;
  for (const y of [10, 20, 30]) await act(async () => scroll(y));
  expect(renders[renders.length - 1]).toBe(first);
  expect(commits).toBe(settled);
  // The offset is written on the UI thread; nothing crosses to JS until the collapse flips.
  expect(scheduleOnRN).not.toHaveBeenCalled();
  await act(async () => scroll(100));
  expect(screen.getByTestId('collapsed-title')).toBeTruthy();
  expect(scheduleOnRN).toHaveBeenCalledTimes(1);
});

describe('top inset', () => {
  const top47 = (el: React.ReactElement) => (
    <SafeAreaProvider initialMetrics={{ frame, insets: { ...insets, top: 47 } }}>{el}</SafeAreaProvider>
  );
  const original = Platform.OS;
  afterEach(() => {
    Platform.OS = original;
  });

  it('on iOS the content padding leaves the top inset to the system', async () => {
    Platform.OS = 'ios';
    await render(top47(<LargeTitle title="Today" />));
    expect(StyleSheet.flatten(screen.getByTestId('large-title-scroll').props.contentContainerStyle).paddingTop).toBe(8);
  });

  it('on Android the content keeps the top inset', async () => {
    Platform.OS = 'android';
    await render(top47(<LargeTitle title="Today" />));
    expect(StyleSheet.flatten(screen.getByTestId('large-title-scroll').props.contentContainerStyle).paddingTop).toBe(47 + 8);
  });

  it('on iOS the title collapses at the same scroll distance as before, counted from the inset', async () => {
    Platform.OS = 'ios';
    await render(top47(<LargeTitle title="Today" />));
    await act(async () => scroll(-47));
    expect(screen.queryByTestId('collapsed-title')).toBeNull();
    await act(async () => scroll(52 - 47 + 1));
    expect(screen.getByTestId('collapsed-title')).toBeTruthy();
  });

  it('on iOS writes the distance from the inset into scrollY', async () => {
    Platform.OS = 'ios';
    const scrollY = makeMutable(0);
    await render(top47(<LargeTitle title="Today" scrollY={scrollY} />));
    await act(async () => scroll(-47));
    expect(scrollY.value).toBe(0);
    await act(async () => scroll(3));
    expect(scrollY.value).toBe(50);
  });

  const scrollTo = () =>
    (ScrollView as unknown as { prototype: { scrollTo: jest.Mock } }).prototype.scrollTo;

  it('pressing the title scrolls to the system rest position', async () => {
    Platform.OS = 'ios';
    scrollTo().mockClear();
    await render(top47(<LargeTitle title="Today" />));
    await fireEvent.press(screen.getByText('Today'));
    expect(scrollTo()).toHaveBeenLastCalledWith({ y: -47, animated: true });
  });

  it('on Android pressing the title scrolls to 0', async () => {
    Platform.OS = 'android';
    scrollTo().mockClear();
    await render(top47(<LargeTitle title="Today" />));
    await fireEvent.press(screen.getByText('Today'));
    expect(scrollTo()).toHaveBeenLastCalledWith({ y: 0, animated: true });
  });

  it('restoreOffset converts an adjusted offset back to the platform one', () => {
    const scrollToFn = jest.fn();
    const ref = { current: { scrollTo: scrollToFn } } as never;
    Platform.OS = 'ios';
    restoreOffset(ref, 30, 47);
    expect(scrollToFn).toHaveBeenLastCalledWith({ y: -17, animated: false });
    Platform.OS = 'android';
    restoreOffset(ref, 30, 47);
    expect(scrollToFn).toHaveBeenLastCalledWith({ y: 30, animated: false });
  });
});
