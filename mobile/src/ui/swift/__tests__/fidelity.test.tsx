import type { ShapeStyle } from '@expo/ui/swift-ui/modifiers';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet, Text as RNText } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { palette } from '../../../theme/palettes';
import { shape } from '../../../theme/shape';
import { SwiftButton } from '../SwiftButton';
import { SwiftCard } from '../SwiftCard';
import { SwiftIconButton } from '../SwiftIconButton';
import { ProfileToolbarButton, SwiftScreen } from '../SwiftScreen';
import { SwiftEditorialHeading, SwiftSectionLabel } from '../SwiftText';
import { ringModifiers } from '../ring';
import { swiftFont } from '../type';
import { size } from '../../../theme/scale';
import { tappable } from '../tappable';

// Things the real @expo/ui does that a plain-view mock would hide (found in the final review).

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 1194, height: 834, scale: 2, fontScale: 1 }),
}));
jest.mock('expo-router', () => ({ router: { navigate: jest.fn() } }));
jest.mock('../../NowPlaying', () => ({ useTabContentInset: () => 0 }));
jest.mock('../../native/liquidGlass', () => ({ liquidGlassAvailable: () => true, useLiquidGlass: () => true }));
jest.mock('../../../api/queries', () => ({ useMe: () => ({ data: { learners: [] } }), useActiveLearnerId: () => null }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

type Mod = { $type: string; params: unknown[] };
const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const wrap = (el: React.ReactElement) => <SafeAreaProvider initialMetrics={{ frame, insets }}>{el}</SafeAreaProvider>;
const mods = (el: { props: { modifiers?: Mod[] } }) => el.props.modifiers ?? [];

describe('what the native views need', () => {
  it('the toolbar wraps the scroll view and its items sit under Toolbar.Content', async () => {
    await render(wrap(<SwiftScreen title="T" trailing={<ProfileToolbarButton />}><RNText>x</RNText></SwiftScreen>));
    const toolbar = screen.getByTestId('swift-toolbar');
    expect(within(toolbar).getByTestId('swift-scroll')).toBeTruthy();
    const content = within(toolbar).getByTestId('swift-toolbar-content');
    expect(within(content).getByRole('button', { name: 'Profile and settings' })).toBeTruthy();
  });

  it('paints the Sand page colour natively, edge to edge, or a wash such as the Today sky', async () => {
    await render(wrap(<SwiftScreen title="T"><RNText>x</RNText></SwiftScreen>));
    const bg = mods(screen.getByTestId('swift-scroll')).find((m) => m.$type === 'background')!;
    expect(bg.params[0]).toBe(palette('lapis', false).bg);
    expect(bg.params[1]).toEqual({ ignoresSafeAreaEdges: 'all' });
    await screen.unmount();
    const sky: ShapeStyle = { type: 'radialGradient', colors: ['#111', '#000'], center: { x: 0.5, y: 0 }, startRadius: 0, endRadius: 420 };
    await render(wrap(<SwiftScreen title="T" wash={sky}><RNText>x</RNText></SwiftScreen>));
    expect(mods(screen.getByTestId('swift-scroll')).find((m) => m.$type === 'background')!.params[0]).toEqual(sky);
  });

  it('a narrow screen centres a 608 pt column (plus the page margins) on a tablet; a wide one has no cap', async () => {
    await render(wrap(<SwiftScreen title="T" column="narrow"><RNText>x</RNText></SwiftScreen>));
    const frames = mods(screen.getByTestId('swift-content')).filter((m) => m.$type === 'frame').map((m) => m.params[0]);
    expect(frames).toEqual([
      expect.objectContaining({ maxWidth: 608 + 2 * 24 }),
      expect.objectContaining({ maxWidth: Infinity, alignment: 'center' }),
    ]);
    await screen.unmount();
    await render(wrap(<SwiftScreen title="T"><RNText>x</RNText></SwiftScreen>));
    expect(mods(screen.getByTestId('swift-content')).filter((m) => m.$type === 'frame')).toHaveLength(0);
  });

  it('no toolbar is drawn without a trailing item', async () => {
    await render(wrap(<SwiftScreen title="T"><RNText>x</RNText></SwiftScreen>));
    expect(screen.queryByTestId('swift-toolbar-content')).toBeNull();
  });

  it('content fades softly under the bars instead of showing through them', async () => {
    await render(wrap(<SwiftScreen title="T"><RNText>x</RNText></SwiftScreen>));
    expect(mods(screen.getByTestId('swift-scroll')).find((m) => m.$type === 'scrollEdgeEffectStyle')?.params).toEqual(['soft', 'all']);
  });

  it('a card has the shared radius and padding, a hairline border and no glass effect', async () => {
    await render(<SwiftCard testID="card"><RNText>x</RNText></SwiftCard>);
    const card = mods(screen.getByTestId('card'));
    expect(card.find((m) => m.$type === 'cornerRadius')?.params[0]).toBe(shape.cardRadius);
    expect(card.find((m) => m.$type === 'padding')?.params[0]).toEqual({ horizontal: shape.cardPadding, vertical: shape.cardPadding });
    expect(card.find((m) => m.$type === 'strokeBorder')?.params[0]).toEqual(
      expect.objectContaining({ style: { lineWidth: StyleSheet.hairlineWidth }, shape: 'roundedRectangle', cornerRadius: shape.cardRadius }),
    );
    expect(card.some((m) => m.$type === 'glassEffect')).toBe(false);
  });

  it('an icon button draws its symbol as a child (the native button ignores systemImage without a label)', async () => {
    const onPress = jest.fn();
    await render(<SwiftIconButton systemImage="bookmark" label="Saved place" onPress={onPress} />);
    const button = screen.getByRole('button', { name: 'Saved place' });
    expect(within(button).getByTestId('symbol-bookmark')).toBeTruthy();
    await fireEvent.press(button);
    expect(onPress).toHaveBeenCalled();
    await screen.unmount();
    await render(<SwiftIconButton systemImage="bookmark" label="Off" onPress={onPress} disabled />);
    expect(screen.getByRole('button', { name: 'Off' }).props.accessibilityState.disabled).toBe(true);
  });

  it('a text button with a systemImage shows the symbol beside its label', async () => {
    await render(<SwiftButton label="Share" systemImage="square.and.arrow.up" onPress={jest.fn()} />);
    const button = screen.getByRole('button', { name: 'Share' });
    expect(within(button).getByTestId('symbol-square.and.arrow.up')).toBeTruthy();
    expect(within(button).getByText('Share')).toBeTruthy();
  });

  it('a button fills the width by default, so the pill spans the card; a second button can opt out', async () => {
    await render(<SwiftButton label="Start" onPress={jest.fn()} />);
    const label = mods(screen.getByTestId('swift-button-label'));
    expect(label.find((m) => m.$type === 'frame')!.params[0]).toEqual(expect.objectContaining({ maxWidth: Infinity }));
    await screen.unmount();
    await render(<SwiftButton label="Review 3" variant="outlined" fill={false} onPress={jest.fn()} />);
    expect(mods(screen.getByTestId('swift-button-label')).find((m) => m.$type === 'frame')).toBeUndefined();
  });

  it('SwiftButton is prominent, tinted or plain, all in the accent', async () => {
    const j = palette('lapis', false);
    const style = (name: string) => {
      const m = mods(screen.getByRole('button', { name }));
      return { style: m.find((x) => x.$type === 'buttonStyle')!.params[0], tint: m.find((x) => x.$type === 'tint')!.params[0] };
    };
    await render(
      <>
        <SwiftButton label="Main" onPress={jest.fn()} />
        <SwiftButton label="Second" variant="tinted" onPress={jest.fn()} />
        <SwiftButton label="Old" variant="outlined" onPress={jest.fn()} />
        <SwiftButton label="Skip" variant="plain" onPress={jest.fn()} />
      </>,
    );
    expect(style('Main')).toEqual({ style: 'borderedProminent', tint: j.buttonFill });
    expect(style('Second')).toEqual({ style: 'bordered', tint: j.accent });
    expect(style('Old')).toEqual({ style: 'bordered', tint: j.accent });
    expect(style('Skip')).toEqual({ style: 'borderless', tint: j.accent });
  });

  it('a button that does not fill the width keeps its label on one line, so "Stage 1" never breaks mid-word', async () => {
    await render(<SwiftButton label="Stage 1" variant="tinted" fill={false} onPress={jest.fn()} />);
    const label = mods(screen.getByText('Stage 1'));
    expect(label.find((m) => m.$type === 'fixedSize')?.params[0]).toEqual({ horizontal: true, vertical: false });
    expect(label.find((m) => m.$type === 'lineLimit')?.params[0]).toBe(1);
    await screen.unmount();
    await render(<SwiftButton label="Start today's portion" onPress={jest.fn()} />);
    expect(mods(screen.getByText("Start today's portion")).find((m) => m.$type === 'fixedSize')).toBeUndefined();
  });

  it('a hugging card sizes to its content, so a tile in a horizontal scroll never truncates its number', async () => {
    await render(<SwiftCard testID="tile" compact hug><RNText>x</RNText></SwiftCard>);
    const m = mods(screen.getByTestId('tile'));
    expect(m.find((x) => x.$type === 'fixedSize')?.params[0]).toEqual({ horizontal: true, vertical: false });
    expect(m.some((x) => x.$type === 'frame' && (x.params[0] as { maxWidth?: number }).maxWidth === Infinity)).toBe(false);
  });

  it('a compact card uses the tighter shared padding for the stats tiles', async () => {
    await render(<SwiftCard testID="tile" compact><RNText>x</RNText></SwiftCard>);
    const pad = mods(screen.getByTestId('tile')).find((m) => m.$type === 'padding')!;
    expect(pad.params[0]).toEqual(expect.objectContaining({ horizontal: shape.cardPaddingCompact, vertical: shape.cardPaddingCompact }));
  });

  it('headings use the heading face at the shared size; section labels keep their case', async () => {
    await render(
      <>
        <SwiftEditorialHeading>Mixed practice</SwiftEditorialHeading>
        <SwiftSectionLabel>Lessons</SwiftSectionLabel>
      </>,
    );
    expect(mods(screen.getByText('Mixed practice'))).toContainEqual(swiftFont('display', size.heading));
    expect(mods(screen.getByText('Lessons'))).toContainEqual(swiftFont('uiMedium', 13));
  });

  it('ring modifiers shrink the native gauge visually before the frame clamps its layout', () => {
    const m = ringModifiers(40, '#000', 'Al-Fatihah, 50 percent');
    const types = m.map((x) => x.$type);
    expect(types.indexOf('scaleEffect')).toBeLessThan(types.indexOf('frame'));
    expect(m.find((x) => x.$type === 'scaleEffect')!.params[0]).toBeCloseTo(40 / 58, 2);
    expect(m.find((x) => x.$type === 'frame')!.params[0]).toEqual({ width: 40, height: 40 });
    expect(m.find((x) => x.$type === 'accessibilityLabel')!.params[0]).toBe('Al-Fatihah, 50 percent');
  });

  it('tappable() makes one VoiceOver button: label, button trait, no child speech, full-row hit area', () => {
    const press = jest.fn();
    const m = tappable('Al-Fatihah, Completed', press);
    const types = m.map((x) => x.$type);
    expect(types).toEqual(expect.arrayContaining(['onTapGesture', 'accessibilityLabel', 'accessibilityElement', 'accessibilityAddTraits', 'contentShape']));
    expect(m.find((x) => x.$type === 'accessibilityElement')!.params).toEqual(['ignore']);
    expect(m.find((x) => x.$type === 'accessibilityAddTraits')!.params).toEqual([['isButton']]);
    expect(m.find((x) => x.$type === 'onTapGesture')!.params[0]).toBe(press);
  });
});
