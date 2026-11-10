import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { palette } from '../../../theme/palettes';
import { Card } from '../Card';
import { Row } from '../Row';
import { SegmentedPill } from '../SegmentedPill';
import { SandButton } from '../SandButton';
import { StarBadge } from '../StarBadge';

// The project has no Node typings, so describe the few calls used here.
const fs = jest.requireActual('fs') as { readFileSync(file: string, enc: 'utf8'): string };
const path = jest.requireActual('path') as { join(...p: string[]): string };
declare const __dirname: string;

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../a11y', () => ({
  useA11y: () => ({ reduceMotion: false, reduceTransparency: false }),
  useGlassOn: () => true,
}));

const flat = (el: { props: { style?: unknown } }) =>
  StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;
const j = palette('sand' as never, false);

describe('sand base components', () => {
  it('Card is a bordered card surface', async () => {
    await render(<Card testID="c" />);
    const s = flat(screen.getByTestId('c'));
    expect(s.borderRadius).toBe(24);
    expect(s.borderWidth).toBe(1);
    expect(s.backgroundColor).toBe(j.card);
    expect(s.borderColor).toBe(j.cardBorder);
  });

  it('Row shows icon, label, subtitle and a chevron, and is at least 56 high', async () => {
    const onPress = jest.fn();
    await render(<Row icon="book" label="Reading" subtitle="Font and size" onPress={onPress} />);
    expect(screen.getByText('Reading')).toBeTruthy();
    expect(screen.getByText('Font and size')).toBeTruthy();
    expect(screen.getByTestId('row-icon')).toBeTruthy();
    expect(screen.getByTestId('row-chevron')).toBeTruthy();
    const btn = screen.getByRole('button', { name: /Reading/ });
    expect(flat(btn).minHeight).toBe(56);
    fireEvent.press(btn);
    expect(onPress).toHaveBeenCalled();
    expect(flat(screen.getByText('Reading')).color).toBe(j.ink);
    expect(flat(screen.getByText('Font and size')).color).toBe(j.muted);
  });

  it('Row without onPress has no chevron or button role', async () => {
    await render(<Row icon="book" label="Version" trailing={<></>} last />);
    expect(screen.queryByTestId('row-chevron')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByTestId('row-divider')).toBeNull();
  });

  it('Row draws a divider unless last', async () => {
    await render(<Row icon="book" label="A" />);
    expect(screen.getByTestId('row-divider')).toBeTruthy();
  });

  it('SegmentedPill selects, announces a radiogroup and calls onChange', async () => {
    const onChange = jest.fn();
    await render(
      <SegmentedPill
        label="Mode"
        options={[
          { value: 'a', label: 'Alpha' },
          { value: 'b', label: 'Beta' },
        ]}
        value="a"
        onChange={onChange}
      />,
    );
    expect(screen.getByTestId('segmented-pill').props.accessibilityRole).toBe('radiogroup');
    expect(screen.getByTestId('segmented-pill').props.accessibilityLabel).toBe('Mode');
    expect(screen.getByRole('radio', { name: 'Alpha' }).props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByRole('radio', { name: 'Beta' }).props.accessibilityState).toEqual({ selected: false });
    fireEvent.press(screen.getByRole('radio', { name: 'Beta' }));
    expect(onChange).toHaveBeenCalledWith('b');
  });

  it('SandButton variants use the right colours, and disabled is outlined with muted text', async () => {
    const press = jest.fn();
    await render(
      <>
        <SandButton label="Brown" variant="filled" onPress={press} />
        <SandButton label="Teal" variant="filled" tone="teal" onPress={press} />
        <SandButton label="OutTeal" variant="outline" tone="teal" onPress={press} />
        <SandButton label="OutBrown" variant="outline" onPress={press} />
        <SandButton label="Off" variant="filled" onPress={press} disabled />
      </>,
    );
    const btn = (n: string) => flat(screen.getByRole('button', { name: n }));
    const txt = (n: string) => flat(screen.getByText(n));
    expect(btn('Brown').backgroundColor).toBe(j.buttonFill);
    expect(txt('Brown').color).toBe(j.buttonInk);
    expect(btn('Brown').height).toBe(52);
    expect(btn('Teal').backgroundColor).toBe(j.teal);
    expect(txt('Teal').color).toBe(j.card);
    expect(btn('OutTeal').borderColor).toBe(j.tealOutline);
    expect(txt('OutTeal').color).toBe(j.tealInk);
    expect(btn('OutBrown').borderColor).toBe(j.outline);
    expect(txt('OutBrown').color).toBe(j.ink);
    expect(btn('Off').backgroundColor).toBe('transparent');
    expect(btn('Off').borderWidth).toBe(1);
    expect(txt('Off').color).toBe(j.muted);
    fireEvent.press(screen.getByRole('button', { name: 'Off' }));
    expect(press).not.toHaveBeenCalled();
    fireEvent.press(screen.getByRole('button', { name: 'Brown' }));
    expect(press).toHaveBeenCalledTimes(1);
  });

  it('StarBadge shows its number', async () => {
    await render(<StarBadge n={36} />);
    expect(screen.getByText('36')).toBeTruthy();
  });

  it('components use no hard-coded colours', () => {
    for (const f of ['Card', 'Row', 'SegmentedPill', 'SandButton', 'StarBadge']) {
      const src = fs.readFileSync(path.join(__dirname, '..', `${f}.tsx`), 'utf8');
      expect(src.match(/#[0-9a-fA-F]{3,8}\b/g)).toBeNull();
    }
  });
});
