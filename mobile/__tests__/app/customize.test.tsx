import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { copy } from '../../src/copy';
import { CustomizeNative } from '../../src/features/settings/CustomizeNative';
import { FAMILIES } from '../../src/features/settings/options';
import { CustomizeSwift } from '../../src/screens/settings/CustomizeSwift';
import { DEFAULT_STUDY, useStudyPrefs } from '../../src/features/settings/studyPrefs';
import { useThemeSettings } from '../../src/theme/settings';

// Previews read Al-Fatihah from the reader's verses; these tests have no server, so the lines are empty.
jest.mock('../../src/features/reader/useSampleAyat', () => ({ useSampleAyat: () => ({ ayah: () => '', words: () => '' }) }));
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
    accent: null,
    haptics: true,
    showStats: true,
  });
});

describe.each([
  ['React Native', CustomizeNative],
  ['SwiftUI', CustomizeSwift],
] as const)('Customise (%s)', (name, Screen) => {
  it('lists Lapis first among the themes', () => {
    expect(FAMILIES[0].label).toBe('Lapis');
  });

  it('changes only the preview until Apply, then saves every choice at once', async () => {
    await render(wrap(<Screen />));
    await fireEvent.press(screen.getByRole('radio', { name: 'Night & Gold' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Dark' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Minimal' }));
    await fireEvent.press(screen.getByRole('radio', { name: copy.accentGarnet }));
    expect(useThemeSettings.getState().family).toBe('paper');
    expect(screen.getByTestId('look-preview')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: copy.customizeApply }));
    const s = useThemeSettings.getState();
    expect(s.family).toBe('nightGold');
    expect(s.appearance).toBe('dark');
    expect(s.glass).toBe('minimal');
    expect(s.reduceGlass).toBe(true);
    expect(s.accent).toBe('garnet');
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

  it('a preset sets the whole look, and Undo goes back to what is saved', async () => {
    await render(wrap(<Screen />));
    await fireEvent.press(screen.getByRole(name === 'SwiftUI' ? 'button' : 'radio', { name: `${copy.presetMidnight}, ${copy.presetMidnightHint}` }));
    expect(screen.getByRole('radio', { name: copy.accentChampagne }).props.accessibilityState).toEqual(expect.objectContaining({ checked: true }));
    await fireEvent.press(screen.getByRole('button', { name: copy.customizeUndo }));
    expect(screen.getByRole('radio', { name: copy.accentTheme }).props.accessibilityState).toEqual(expect.objectContaining({ checked: true }));
    expect(screen.queryByRole('button', { name: copy.customizeUndo })).toBeNull();
    expect(useThemeSettings.getState().accent).toBeNull();
  });
});
