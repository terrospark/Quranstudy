import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text as RNText } from 'react-native';
import { haptics } from '../../../haptics';
import { palette } from '../../../theme/palettes';
import { SwiftChips } from '../SwiftChips';
import { SwiftIconButton } from '../SwiftIconButton';
import { SwiftSheet } from '../SwiftSheet';

jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

type Mod = { $type: string; params: unknown[] };
const mods = (el: { props: { modifiers?: Mod[] } }) => el.props.modifiers ?? [];
const options = [
  { value: 1, label: '1×' },
  { value: 2, label: '2×' },
  { value: 3, label: '3×' },
  { value: 5, label: '5×' },
];

beforeEach(() => jest.mocked(haptics.select).mockClear());

describe('SwiftSheet', () => {
  it('hosts its children in a scroll view painted with the page colour, edge to edge', async () => {
    await render(<SwiftSheet testID="sheet"><RNText>inside</RNText></SwiftSheet>);
    expect(screen.getByText('inside')).toBeTruthy();
    const bg = mods(screen.getByTestId('swift-sheet-scroll')).find((m) => m.$type === 'background')!;
    expect(bg.params[0]).toBe(palette('paper', false).bg);
    expect(bg.params[1]).toEqual({ ignoresSafeAreaEdges: 'all' });
  });
});

describe('SwiftChips', () => {
  it('draws one pill per option, the chosen one prominent', async () => {
    await render(<SwiftChips label="Repeat each ayah" options={options} value={2} onChange={jest.fn()} />);
    expect(screen.getByText('Repeat each ayah')).toBeTruthy();
    const style = (name: string) => mods(screen.getByRole('button', { name })).find((m) => m.$type === 'buttonStyle')!.params[0];
    expect(options.map((o) => style(o.label))).toEqual(['bordered', 'borderedProminent', 'bordered', 'bordered']);
    const traits = mods(screen.getByRole('button', { name: '2×' })).find((m) => m.$type === 'accessibilityAddTraits');
    expect(traits?.params[0]).toEqual(['isSelected']);
  });

  it('reports a new choice once, with a haptic, and ignores the chosen chip', async () => {
    const onChange = jest.fn();
    await render(<SwiftChips label="Repeat each ayah" options={options} value={2} onChange={onChange} />);
    await fireEvent.press(screen.getByRole('button', { name: '3×' }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(3);
    expect(haptics.select).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: '2×' }));
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

describe('SwiftIconButton', () => {
  const frameOf = (name: string) => mods(screen.getByTestId(`symbol-${name}`)).find((m) => m.$type === 'frame')?.params[0];

  it('outside a navigation toolbar it takes a 44 pt hit area, the whole square tappable', async () => {
    await render(<SwiftIconButton systemImage="minus" label="Decrease" onPress={jest.fn()} hitArea />);
    expect(frameOf('minus')).toEqual({ width: 44, height: 44 });
    expect(mods(screen.getByTestId('symbol-minus')).some((m) => m.$type === 'contentShape')).toBe(true);
  });

  it('inside a navigation toolbar it stays bare (the toolbar supplies the hit area)', async () => {
    await render(<SwiftIconButton systemImage="bookmark" label="Bookmarks" onPress={jest.fn()} />);
    expect(frameOf('bookmark')).toBeUndefined();
  });
});
