import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Text as RNText } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SwiftButton } from '../SwiftButton';
import { SwiftCard } from '../SwiftCard';
import { SwiftIconButton } from '../SwiftIconButton';
import { ProfileToolbarButton, SwiftScreen } from '../SwiftScreen';
import { ringModifiers } from '../ring';
import { tappable } from '../tappable';

// Things the real @expo/ui does that a plain-view mock would hide (found in the final review).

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

  it('no toolbar is drawn without a trailing item', async () => {
    await render(wrap(<SwiftScreen title="T"><RNText>x</RNText></SwiftScreen>));
    expect(screen.queryByTestId('swift-toolbar-content')).toBeNull();
  });

  it('a glass card has a 24 pt corner radius (the native default is square)', async () => {
    await render(<SwiftCard testID="card"><RNText>x</RNText></SwiftCard>);
    const glass = mods(screen.getByTestId('card')).find((m) => m.$type === 'glassEffect');
    expect(glass).toBeTruthy();
    expect(glass!.params[0]).toEqual(expect.objectContaining({ shape: 'roundedRectangle', cornerRadius: 24 }));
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

  it('a compact card uses 14 pt padding for the stats tiles', async () => {
    await render(<SwiftCard testID="tile" compact><RNText>x</RNText></SwiftCard>);
    const pad = mods(screen.getByTestId('tile')).find((m) => m.$type === 'padding')!;
    expect(pad.params[0]).toEqual(expect.objectContaining({ horizontal: 14, vertical: 14 }));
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
