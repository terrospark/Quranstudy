import { render, screen, within } from '@testing-library/react-native';
import { StyleSheet, Text as RNText, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { palette } from '../../../theme/palettes';
import { SwiftPage } from '../SwiftPage';
import { SwiftRNHostView } from '../SwiftRNHostView';

let mockWidth = 390;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 844, scale: 2, fontScale: 1 }),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

type Mod = { $type: string; params: unknown[] };
const mods = (el: { props: { modifiers?: Mod[] } }) => el.props.modifiers ?? [];
const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 34, left: 0, right: 0 };
const wrap = (el: React.ReactElement) => <SafeAreaProvider initialMetrics={{ frame, insets }}>{el}</SafeAreaProvider>;

beforeEach(() => {
  mockWidth = 390;
});

describe('SwiftPage', () => {
  it('has a top row with leading, middle and trailing in order, outside the scroll view', async () => {
    await render(wrap(<SwiftPage leading={<RNText>L</RNText>} middle={<RNText>M</RNText>} trailing={<RNText>T</RNText>}><RNText>body</RNText></SwiftPage>));
    const top = screen.getByTestId('swift-page-top');
    expect(within(top).getAllByText(/^[LMT]$/).map((n) => n.props.children)).toEqual(['L', 'M', 'T']);
    expect(within(screen.getByTestId('swift-page-scroll')).queryByText('L')).toBeNull();
    expect(within(screen.getByTestId('swift-page-scroll')).getByText('body')).toBeTruthy();
  });

  it('paints the body with the page colour, edge to edge', async () => {
    await render(wrap(<SwiftPage><RNText>x</RNText></SwiftPage>));
    const bg = mods(screen.getByTestId('swift-page-scroll')).find((m) => m.$type === 'background')!;
    expect(bg.params[0]).toBe(palette('lapis', false).bg);
    expect(bg.params[1]).toEqual({ ignoresSafeAreaEdges: 'all' });
  });

  it('puts the footer outside the scroll view, and keeps the host clear of both safe areas itself', async () => {
    await render(wrap(<SwiftPage footer={<RNText>Start</RNText>}><RNText>x</RNText></SwiftPage>));
    const footer = screen.getByTestId('swift-page-footer');
    expect(within(footer).getByText('Start')).toBeTruthy();
    expect(within(screen.getByTestId('swift-page-scroll')).queryByText('Start')).toBeNull();
    // The React Native wrapper insets the host by the status bar and the home indicator, so the
    // SwiftUI side adds no safe-area padding of its own (it would be counted twice).
    expect(StyleSheet.flatten(screen.getByTestId('swift-page').props.style)).toMatchObject({ paddingTop: 0, paddingBottom: 34 });
    const pad = mods(footer).find((m) => m.$type === 'padding')!.params[0] as { bottom?: number };
    expect(pad.bottom).toBe(8);
  });

  it('has no footer when none is given', async () => {
    await render(wrap(<SwiftPage><RNText>x</RNText></SwiftPage>));
    expect(screen.queryByTestId('swift-page-footer')).toBeNull();
  });

  it('caps narrow and wide content to the available viewport width', async () => {
    mockWidth = 1194;
    await render(wrap(<SwiftPage column="narrow"><RNText>x</RNText></SwiftPage>));
    const frames = mods(screen.getByTestId('swift-page-content')).filter((m) => m.$type === 'frame').map((m) => m.params[0]);
    expect(frames).toEqual([
      expect.objectContaining({ maxWidth: 608 + 2 * 24 }),
      expect.objectContaining({ maxWidth: Infinity, alignment: 'center' }),
    ]);
    await screen.unmount();
    await render(wrap(<SwiftPage column="wide"><RNText>x</RNText></SwiftPage>));
    expect(mods(screen.getByTestId('swift-page-content')).filter((m) => m.$type === 'frame')).toEqual([
      expect.objectContaining({ $type: 'frame', params: [expect.objectContaining({ maxWidth: 1194 })] }),
    ]);
  });

  it('keeps the footer in the same column as the body on a tablet, not edge to edge', async () => {
    mockWidth = 1194;
    await render(wrap(<SwiftPage column="narrow" footer={<RNText>Start</RNText>}><RNText>x</RNText></SwiftPage>));
    const frames = mods(screen.getByTestId('swift-page-footer')).filter((m) => m.$type === 'frame').map((m) => m.params[0]);
    expect(frames).toEqual([
      expect.objectContaining({ maxWidth: 608 + 2 * 24 }),
      expect.objectContaining({ maxWidth: Infinity, alignment: 'center' }),
    ]);
    await screen.unmount();
    await render(wrap(<SwiftPage column="wide" footer={<RNText>Start</RNText>}><RNText>x</RNText></SwiftPage>));
    expect(mods(screen.getByTestId('swift-page-footer')).filter((m) => m.$type === 'frame')).toEqual([
      expect.objectContaining({ $type: 'frame', params: [expect.objectContaining({ maxWidth: 1194 })] }),
    ]);
  });

  it('scroll={false} draws the body without a scroll view', async () => {
    await render(wrap(<SwiftPage scroll={false}><RNText>list</RNText></SwiftPage>));
    expect(screen.queryByTestId('swift-page-scroll')).toBeNull();
    expect(screen.getByText('list')).toBeTruthy();
  });
});

describe('SwiftRNHostView', () => {
  it('matches hosted content height while taking its width from the SwiftUI proposal', () => {
    const host = SwiftRNHostView({ children: <View style={{ width: '100%' }} /> });
    expect(host.props.matchContents).toEqual({ vertical: true });
  });
});

describe('the SwiftUI mock for the Practice screens', () => {
  it('a TextField is typed into through onTextChange', async () => {
    const { TextField } = jest.requireMock('@expo/ui/swift-ui');
    const { fireEvent } = jest.requireActual('@testing-library/react-native');
    const onTextChange = jest.fn();
    await render(<TextField placeholder="Search words" onTextChange={onTextChange} />);
    await fireEvent.changeText(screen.getByPlaceholderText('Search words'), 'mercy');
    expect(onTextChange).toHaveBeenCalledWith('mercy');
  });
});
