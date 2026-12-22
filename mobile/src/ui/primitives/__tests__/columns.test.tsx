import { render, renderHook, screen } from '@testing-library/react-native';
import { useEffect } from 'react';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SwiftTwoStacks } from '../../swift/SwiftTwoStacks';
import { columnLayout, columnsFor, useColumns } from '../columns';
import { TwoStacks } from '../TwoStacks';

let mockWidth = 1194;
let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 800, scale: 2, fontScale: mockFontScale }),
}));
beforeEach(() => {
  mockWidth = 1194;
  mockFontScale = 1;
});

const wrap = (el: React.ReactElement, side = 0) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: mockWidth, height: 800 }, insets: { top: 0, bottom: 0, left: side, right: side } }}>
    {el}
  </SafeAreaProvider>
);

it('needs two columns of 360 and the gap, and more room for larger text', () => {
  expect(columnsFor(735, 1)).toBe(1);
  expect(columnsFor(736, 1)).toBe(2);
  expect(columnsFor(1146, 1.5)).toBe(2);
  expect(columnsFor(1146, 1.6)).toBe(1);
});

it.each([
  [320, 1],
  [393, 1],
  [768, 1],
  [810, 2],
  [834, 2],
  [1194, 2],
])('a window %i wide has %i column(s)', async (width, columns) => {
  mockWidth = width;
  const { result } = await renderHook(() => useColumns(), { wrapper: ({ children }) => wrap(<>{children}</>) });
  expect(result.current.columns).toBe(columns);
});

it('one column stops at 608, two at 1080 together', () => {
  expect(columnLayout(720, 1)).toEqual({ columns: 1, total: 608, column: 608 });
  expect(columnLayout(1318, 1)).toEqual({ columns: 2, total: 1080, column: 532 });
});

it('leaves the side insets out of the room there is', async () => {
  mockWidth = 810;
  const { result } = await renderHook(() => useColumns(), { wrapper: ({ children }) => wrap(<>{children}</>, 20) });
  expect(result.current.columns).toBe(1);
});

it('turning the device moves the cards and does not start them again', async () => {
  const mounted = jest.fn();
  function Card() {
    useEffect(() => {
      mounted();
    }, []);
    return <Text>card</Text>;
  }
  const ui = () => <TwoStacks testID="stacks" first={<Text>one</Text>} second={<Card />} />;
  const direction = () => StyleSheet.flatten(screen.getByTestId('stacks').props.style).flexDirection;
  mockWidth = 768;
  await render(wrap(ui()));
  expect(direction()).toBeUndefined();
  mockWidth = 1024;
  await screen.rerender(wrap(ui()));
  expect(direction()).toBe('row');
  expect(mounted).toHaveBeenCalledTimes(1);
});

it('keeps the same gap between the columns in either reading direction', async () => {
  await render(wrap(<TwoStacks testID="stacks" first={<Text>one</Text>} second={<Text>two</Text>} />));
  const row = screen.getByTestId('stacks');
  const margin = (node: unknown) => {
    const style = StyleSheet.flatten((node as typeof row).props.style);
    expect(style.marginStart).toBeUndefined();
    expect(style.marginLeft).toBeUndefined();
    return style.marginHorizontal as number;
  };
  const [first, second] = row.children;
  expect(margin(first)).toBe(margin(second));
  expect(margin(row)).toBe(-margin(first));
});

it('SwiftUI: two stacks side by side, top aligned; on a phone the cards alone', async () => {
  const ui = () => <SwiftTwoStacks first={<Text>one</Text>} second={<Text>two</Text>} />;
  await render(wrap(ui()));
  expect(screen.getByTestId('swift-two-stacks').props.alignment).toBe('top');
  mockWidth = 393;
  await screen.rerender(wrap(ui()));
  expect(screen.queryByTestId('swift-two-stacks')).toBeNull();
  expect(screen.getByText('two')).toBeTruthy();
});
