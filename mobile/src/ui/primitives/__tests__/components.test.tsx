import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { contrast } from '../../../theme/contrast';
import { getAnimatedStyle } from 'react-native-reanimated';
import { palette } from '../../../theme/palettes';
import { shape } from '../../../theme/shape';
import { size } from '../../../theme/scale';
import { Card } from '../Card';
import { Row } from '../Row';
import { useInterfaceLanguage } from '../../../i18n/store';
import { ChoicePill } from '../ChoicePill';
import { ActionButton } from '../ActionButton';
import { NumberMark } from '../NumberMark';

// The project has no Node typings, so describe the few calls used here.
const fs = jest.requireActual('fs') as { readFileSync(file: string, enc: 'utf8'): string };
const path = jest.requireActual('path') as { join(...p: string[]): string };
declare const __dirname: string;

let mockDark = false;
jest.mock('../../../theme/theme', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { palette: pal } = require('../../../theme/palettes');
  return { useJariya: () => pal('paper', mockDark) };
});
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
const j = palette('paper' as never, false);

describe('shared UI components', () => {
  it('Card is a flat bordered surface in the shared shape, with no shadow', async () => {
    await render(<Card testID="c" />);
    const s = flat(screen.getByTestId('c'));
    expect(s.borderRadius).toBe(shape.cardRadius);
    expect(s.shadowOpacity).toBeUndefined();
    expect(s.elevation).toBeUndefined();
    expect(s.borderWidth).toBe(StyleSheet.hairlineWidth);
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

  it('Row comingSoon: muted, not a button, reads "Notifications, Coming soon"', async () => {
    for (const dark of [false, true]) {
      mockDark = dark;
      const pal = palette('paper', dark);
      await render(<Row icon="bell" label="Notifications" onPress={jest.fn()} comingSoon />);
      // No button role and no Pressable: RNTL's press would reach the composite's onPress prop, so the role is the check.
      expect(screen.queryByRole('button')).toBeNull();
      expect(screen.queryByTestId('row-chevron')).toBeNull();
      expect(screen.getByLabelText('Notifications, Coming soon').props.onPress).toBeUndefined();
      expect(screen.getByText('Coming soon')).toBeTruthy();
      expect(flat(screen.getByText('Notifications')).color).toBe(pal.muted);
      expect(contrast(pal.muted, pal.card)).toBeGreaterThanOrEqual(4.5);
      await screen.unmount();
    }
    mockDark = false;
  });

  it('ChoicePill segments are at least 44pt tall touch targets', async () => {
    await render(
      <ChoicePill label="Mode" options={[{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }]} value="a" onChange={() => {}} />,
    );
    const seg = StyleSheet.flatten(screen.getByRole('radio', { name: 'Alpha' }).props.style);
    expect(seg.minHeight).toBeGreaterThanOrEqual(44);
  });

  it('ChoicePill selects, announces a radiogroup and calls onChange', async () => {
    const onChange = jest.fn();
    await render(
      <ChoicePill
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

  it('ActionButton is filled, tinted or plain; the old outline name draws as tinted', async () => {
    const press = jest.fn();
    await render(
      <>
        <ActionButton label="Main" variant="filled" onPress={press} />
        <ActionButton label="Teal" variant="filled" tone="teal" onPress={press} />
        <ActionButton label="Second" variant="tinted" onPress={press} />
        <ActionButton label="Old" variant="outline" tone="teal" onPress={press} />
        <ActionButton label="Skip" variant="plain" onPress={press} />
      </>,
    );
    const btn = (n: string) => flat(screen.getByRole('button', { name: n }));
    const txt = (n: string) => flat(screen.getByText(n));
    expect(btn('Main').backgroundColor).toBe(j.buttonFill);
    expect(txt('Main').color).toBe(j.buttonInk);
    expect(btn('Main').minHeight).toBe(52);
    expect(btn('Teal').backgroundColor).toBe(j.teal);
    expect(txt('Teal').color).toBe(j.card);
    for (const name of ['Second', 'Old']) {
      expect(btn(name).backgroundColor).toBe(j.tintFill);
      expect(btn(name).borderColor).toBe('transparent');
      expect(txt(name).color).toBe(j.tintInk);
    }
    expect(btn('Skip').backgroundColor).toBe('transparent');
    expect(btn('Skip').borderColor).toBe('transparent');
    expect(txt('Skip').color).toBe(j.accent);
    expect(btn('Skip').minHeight).toBeGreaterThanOrEqual(44);
    fireEvent.press(screen.getByRole('button', { name: 'Main' }));
    expect(press).toHaveBeenCalledTimes(1);
  });

  it('a disabled ActionButton is a faded tint with muted text, whatever its variant', async () => {
    const press = jest.fn();
    await render(
      <>
        <ActionButton label="OffMain" variant="filled" onPress={press} disabled />
        <ActionButton label="OffSecond" variant="tinted" onPress={press} disabled />
      </>,
    );
    for (const name of ['OffMain', 'OffSecond']) {
      const b = flat(screen.getByRole('button', { name }));
      expect(b.backgroundColor).toBe(j.tintFill);
      expect(b.borderColor).toBe('transparent');
      expect(b.opacity).toBe(0.5);
      expect(flat(screen.getByText(name)).color).toBe(j.muted);
    }
    fireEvent.press(screen.getByRole('button', { name: 'OffMain' }));
    expect(press).not.toHaveBeenCalled();
  });

  it('NumberMark shows its number in the 28pt outlined circle', async () => {
    await render(<NumberMark n={36} />);
    expect(screen.getByText('36')).toBeTruthy();
    expect(flat(screen.getByTestId('number-mark'))).toMatchObject({
      width: 28,
      height: 28,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 14,
      borderColor: j.soft,
    });
  });

  it('components use no hard-coded colours', () => {
    for (const f of ['Card', 'Row', 'ChoicePill', 'ActionButton', 'NumberMark']) {
      const src = fs.readFileSync(path.join(__dirname, '..', `${f}.tsx`), 'utf8');
      expect(src.match(/#[0-9a-fA-F]{3,8}\b/g)).toBeNull();
    }
  });

  it.each([false, true])('NumberMark number reads on paper (dark=%s)', async (dark) => {
    mockDark = dark;
    const pj = palette('paper' as never, dark);
    await render(<NumberMark n={7} />);
    const color = flat(screen.getByText('7')).color as string;
    expect(color).toBe(pj.soft);
    expect(contrast(color, pj.bg)).toBeGreaterThanOrEqual(4.5);
    mockDark = false;
  });

  it('headings use the heading face at the shared size; section labels are sentence case', async () => {
    const { EditorialHeading, SectionLabel } = require('../EditorialText') as typeof import('../EditorialText');
    await render(
      <>
        <EditorialHeading>Read</EditorialHeading>
        <SectionLabel>Continue</SectionLabel>
      </>,
    );
    expect(flat(screen.getByText('Read'))).toMatchObject({ fontFamily: 'BricolageGrotesque-Bold', fontWeight: undefined, fontSize: size.heading });
    expect(flat(screen.getByText('Continue'))).toMatchObject({
      fontFamily: 'InstrumentSans-Medium',
      fontWeight: undefined,
      fontSize: 13,
    });
    expect(flat(screen.getByText('Continue')).textTransform).toBeUndefined();
  });

  it.each([false, true])(
    'ChoicePill selected ring is 3:1 on the track; unselected reserves 1pt (dark=%s)',
    async (dark) => {
      mockDark = dark;
      const pj = palette('paper' as never, dark);
      await render(
        <ChoicePill
          label="M"
          options={[
            { value: 'a', label: 'A' },
            { value: 'b', label: 'B' },
          ]}
          value="a"
          onChange={() => {}}
        />,
      );
      const ring = flat(screen.getByTestId('segmented-pill-selected'));
      expect(ring.borderWidth).toBe(1);
      expect(ring.borderColor).toBe(pj.goldText);
      expect(contrast(pj.goldText, pj.track)).toBeGreaterThanOrEqual(3);
      const other = flat(screen.getByRole('radio', { name: 'B' }));
      expect(other.borderWidth).toBe(1);
      expect(other.borderColor).toBe('transparent');
      mockDark = false;
    },
  );

  it('Row label includes the subtitle for screen readers', async () => {
    await render(<Row icon="book" label="Reading" subtitle="Font and size" onPress={() => {}} />);
    expect(screen.getByRole('button', { name: 'Reading, Font and size' })).toBeTruthy();
  });

  it('ChoicePill places the pill at the selected option on first layout without sliding', async () => {
    jest.useFakeTimers();
    await render(
      <ChoicePill
        label="M"
        options={[
          { value: 'a', label: 'A' },
          { value: 'b', label: 'B' },
        ]}
        value="b"
        onChange={() => {}}
      />,
    );
    await fireEvent(screen.getByTestId('segmented-pill'), 'layout', {
      nativeEvent: { layout: { width: 208, height: 44 } },
    });
    await act(async () => {
      jest.advanceTimersByTime(16);
    });
    const st = (getAnimatedStyle as unknown as (e: unknown) => Record<string, unknown>)(
      screen.getByTestId('segmented-pill-selected'),
    );
    const tx = (st.transform as { translateX: number }[])[0].translateX;
    expect(tx).toBe(100);
    jest.useRealTimers();
  });

  it('ChoicePill slides the other way in Arabic, where the first choice is on the right', async () => {
    jest.useFakeTimers();
    useInterfaceLanguage.setState({ account: 'ar' });
    try {
      await render(
        <ChoicePill
          label="M"
          options={[
            { value: 'a', label: 'A' },
            { value: 'b', label: 'B' },
          ]}
          value="b"
          onChange={() => {}}
        />,
      );
      await fireEvent(screen.getByTestId('segmented-pill'), 'layout', { nativeEvent: { layout: { width: 208, height: 44 } } });
      await act(async () => {
        jest.advanceTimersByTime(16);
      });
      const st = (getAnimatedStyle as unknown as (e: unknown) => Record<string, unknown>)(screen.getByTestId('segmented-pill-selected'));
      expect((st.transform as { translateX: number }[])[0].translateX).toBe(-100);
    } finally {
      useInterfaceLanguage.setState({ account: null });
      jest.useRealTimers();
    }
  });
});
