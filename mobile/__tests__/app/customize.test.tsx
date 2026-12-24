import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { copy } from '../../src/copy';
import { CustomizeNative } from '../../src/features/settings/CustomizeNative';
import { FAMILIES } from '../../src/features/settings/options';
import { CustomizeSwift } from '../../src/screens/settings/CustomizeSwift';
import { DEFAULT_STUDY, useStudyPrefs } from '../../src/features/settings/studyPrefs';
import { useThemeSettings } from '../../src/theme/settings';

// Previews read Al-Fatihah from the reader's verses; these tests have no server, so the lines are empty.
jest.mock('../../src/features/reader/useSampleAyat', () => ({ useSampleAyat: () => ({ verse: () => undefined }) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true, replace: jest.fn() } }));
jest.mock('../../src/haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const wrap = (node: React.ReactNode) => <SafeAreaProvider initialMetrics={{ frame, insets }}>{node}</SafeAreaProvider>;

beforeEach(() => {
  useStudyPrefs.setState({ ...DEFAULT_STUDY });
  useThemeSettings.setState({
    family: 'paper',
    appearance: 'system',
    glass: 'balanced',
    reduceGlass: false,
    colour: null,
    trim: null,
    haptics: true,
    showStats: true,
  });
});

describe.each([
  ['React Native', CustomizeNative],
  ['SwiftUI', CustomizeSwift],
] as const)('Customise (%s)', (_name, Screen) => {
  it('lists Lapis first among the themes', () => {
    expect(FAMILIES[0].label).toBe('Lapis');
  });

  it('changes only the preview until Apply, then saves every choice at once', async () => {
    await render(wrap(<Screen />));
    await fireEvent.press(screen.getByRole('radio', { name: 'Night & Gold' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Dark' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Minimal' }));
    await fireEvent.press(screen.getByRole('radio', { name: copy.ornamentSilver }));
    expect(useThemeSettings.getState().family).toBe('paper');
    expect(screen.getByTestId('look-preview')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: copy.customizeApply }));
    const s = useThemeSettings.getState();
    expect(s.family).toBe('nightGold');
    expect(s.appearance).toBe('dark');
    expect(s.glass).toBe('minimal');
    expect(s.reduceGlass).toBe(true);
    expect(s.colour).toBeNull();
    expect(s.trim).toBe('silver');
  });

  it('shows every theme as a named colour circle, one of them selected, with its whole name readable', async () => {
    await render(wrap(<Screen />));
    for (const f of FAMILIES) {
      const circle = screen.getByRole('radio', { name: f.label });
      expect(circle.props.testID).toBe(`settings-theme-${f.value}`);
      expect(circle.props.accessibilityState).toEqual(expect.objectContaining({ selected: f.value === 'paper' }));
      expect(StyleSheet.flatten(circle.props.style).minHeight).toBeGreaterThanOrEqual(44);
      const label = within(circle).getByText(f.label);
      expect(StyleSheet.flatten(label.props.style).fontSize).toBeGreaterThanOrEqual(12);
      expect(label.props.numberOfLines).toBeUndefined();
      expect(label.props.adjustsFontSizeToFit).toBeFalsy();
    }
    await fireEvent.press(screen.getByRole('radio', { name: 'Night & Gold' }));
    expect(screen.getByRole('radio', { name: 'Night & Gold' }).props.accessibilityState.selected).toBe(true);
    expect(screen.getByRole('radio', { name: 'Paper' }).props.accessibilityState.selected).toBe(false);
  });

  it('saves study preferences the moment they change, without Apply', async () => {
    await render(wrap(<Screen />));
    await fireEvent.press(screen.getByRole('radio', { name: copy.readTabJuz }));
    await fireEvent.press(screen.getByRole('radio', { name: copy.lengthOption(20) }));
    await fireEvent(screen.getByLabelText(copy.customizeArabicNames), 'valueChange', false);
    await fireEvent(screen.getByLabelText(copy.customizeArabicTerms), 'valueChange', false);
    expect(useStudyPrefs.getState()).toEqual(expect.objectContaining({ readTab: 'juz', sessionLength: 20, arabicNames: false, arabicTerms: false }));
    await fireEvent.press(screen.getByRole('radio', { name: copy.customizeSessionAsk }));
    expect(useStudyPrefs.getState().sessionLength).toBe('ask');
    // The look is untouched: study choices never mark the draft dirty.
    expect(screen.getByRole('button', { name: copy.customizeApplied })).toBeTruthy();
  });

  it('a named colour takes the place of the theme, and Undo goes back to what is saved', async () => {
    await render(wrap(<Screen />));
    await fireEvent.press(screen.getByTestId('colour-plum'));
    expect(screen.getByTestId('colour-plum').props.accessibilityState).toEqual(expect.objectContaining({ checked: true }));
    expect(screen.getByRole('radio', { name: 'Paper' }).props.accessibilityState.selected).toBe(false);
    expect(useThemeSettings.getState().colour).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: copy.customizeUndo }));
    expect(screen.getByRole('radio', { name: 'Paper' }).props.accessibilityState.selected).toBe(true);
    expect(screen.queryByRole('button', { name: copy.customizeUndo })).toBeNull();
  });

  it('goes back to Jariya blue in one press', async () => {
    useThemeSettings.setState({ family: 'aurora', colour: '#FFFF00', trim: 'silver' });
    await render(wrap(<Screen />));
    await fireEvent.press(screen.getByRole('button', { name: copy.customizeReset }));
    await fireEvent.press(screen.getAllByRole('button', { name: copy.customizeApply })[0]!);
    expect(useThemeSettings.getState()).toEqual(expect.objectContaining({ family: 'lapis', colour: null, trim: null }));
  });

  it('says so when a colour had to move to stay readable, and not when it did not', async () => {
    useThemeSettings.setState({ appearance: 'light', colour: '#FFFF00' });
    await render(wrap(<Screen />));
    expect(screen.getByTestId('look-adjusted')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('colour-violet'));
    expect(screen.queryByTestId('look-adjusted')).toBeNull();
  });
});

describe('any colour', () => {
  it('Android and web: a typed code is taken once it is whole', async () => {
    await render(wrap(<CustomizeNative />));
    await fireEvent.changeText(screen.getByTestId('colour-code'), '#c218');
    expect(screen.getByText(copy.customizeCodeHint)).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('colour-code'), '#c2185b');
    await fireEvent.press(screen.getAllByRole('button', { name: copy.customizeApply })[0]!);
    expect(useThemeSettings.getState().colour).toBe('#C2185B');
  });

  it('Android and web: a screen reader moves a strip a step at a time', async () => {
    await render(wrap(<CustomizeNative />));
    const before = screen.getByTestId('colour-hue').props.accessibilityValue;
    await fireEvent(screen.getByTestId('colour-hue'), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(screen.getByTestId('colour-hue').props.accessibilityValue).not.toEqual(before);
    expect(useThemeSettings.getState().colour).toBeNull();
  });

  it.each([
    ['Undo', () => screen.getAllByRole('button', { name: copy.customizeUndo })[0]!, null],
    ['a ready-made theme', () => screen.getByTestId('settings-theme-aurora'), null],
    ['a named colour', () => screen.getByTestId('colour-violet'), '#6A4BC0'],
  ] as const)('Android and web: the last of a drag does not undo %s', async (_name, target, colour) => {
    jest.useFakeTimers();
    try {
      await render(wrap(<CustomizeNative />));
      const step = () => fireEvent(screen.getByTestId('colour-hue'), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
      await step();
      await step();
      await fireEvent.press(target());
      await act(async () => {
        jest.advanceTimersByTime(500);
      });
      const code = screen.getByTestId('colour-code').props.value;
      if (colour) expect(code).toBe(colour);
      const apply = screen.queryAllByRole('button', { name: copy.customizeApply })[0];
      if (apply) await fireEvent.press(apply);
      expect(useThemeSettings.getState().colour).toBe(colour);
    } finally {
      jest.useRealTimers();
    }
  });

  it('Android and web: Apply saves the last of a drag, and nothing lands after it', async () => {
    jest.useFakeTimers();
    try {
      await render(wrap(<CustomizeNative />));
      const step = (id: string) => fireEvent(screen.getByTestId(id), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
      await step('colour-hue');
      const first = screen.getByTestId('colour-code').props.value;
      await step('colour-brightness');
      await fireEvent.press(screen.getAllByRole('button', { name: copy.customizeApply })[0]!);
      const saved = useThemeSettings.getState().colour;
      expect(saved).not.toBe(first);
      await act(async () => {
        jest.advanceTimersByTime(500);
      });
      expect(screen.getByTestId('colour-code').props.value).toBe(saved);
      expect(screen.queryByRole('button', { name: copy.customizeUndo })).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it('Android and web: Undo drops a drag from a grey, which has no hue to show', async () => {
    jest.useFakeTimers();
    try {
      useThemeSettings.setState({ colour: '#808080', trim: 'silver' });
      await render(wrap(<CustomizeNative />));
      const step = (id: string) => fireEvent(screen.getByTestId(id), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
      await fireEvent.press(screen.getByRole('radio', { name: 'Minimal' }));
      await step('colour-hue');
      await step('colour-saturation');
      await fireEvent.press(screen.getByRole('button', { name: copy.customizeUndo }));
      await act(async () => {
        jest.advanceTimersByTime(500);
      });
      expect(screen.getByTestId('colour-code').props.value).toBe('#808080');
      expect(screen.queryByRole('button', { name: copy.customizeUndo })).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it('Android and web: Undo clears a typed code too', async () => {
    await render(wrap(<CustomizeNative />));
    const before = screen.getByTestId('colour-code').props.value;
    await fireEvent.changeText(screen.getByTestId('colour-code'), '#C62828');
    await fireEvent.press(screen.getByRole('button', { name: copy.customizeUndo }));
    expect(screen.getByTestId('colour-code').props.value).toBe(before);
  });

  it('iPhone: Apply saves the newest pick, even one still on its way', async () => {
    await render(wrap(<CustomizeSwift />));
    await fireEvent(screen.getByTestId('colour-any'), 'selectionChange', '#C2185BFF');
    await fireEvent(screen.getByTestId('colour-any'), 'selectionChange', '#2E7D4FFF');
    await fireEvent.press(screen.getByRole('button', { name: copy.customizeApply }));
    expect(useThemeSettings.getState().colour).toBe('#2E7D4F');
  });

  it('iPhone: the system picker sets the draft, opacity left out', async () => {
    await render(wrap(<CustomizeSwift />));
    await fireEvent(screen.getByTestId('colour-any'), 'selectionChange', '#C2185BFF');
    await fireEvent.press(screen.getByRole('button', { name: copy.customizeApply }));
    expect(useThemeSettings.getState().colour).toBe('#C2185B');
  });
});
