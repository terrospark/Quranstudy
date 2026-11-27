import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { copy } from '../../../copy';
import { MODE_SWITCH_HEIGHT,
  ReadingModeSwitch,
  changeReadingMode,
  clearCarriedPlace,
  setReadingPlaceSource,
  startingPlace,
  useReadingMode,
} from '../ReadingModeSwitch';
import { ReadingModeSwitchSwift } from '../swift/ReadingModeSwitchSwift';
import { useReaderSettings } from '../readerSettings';

jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn(), warn: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

beforeEach(() => useReaderSettings.setState({ layout: 'wordByWord' }));

describe.each([
  ['React Native', ReadingModeSwitch],
  ['SwiftUI', ReadingModeSwitchSwift],
])('reading mode switch (%s)', (_name, Switch) => {
  it('shows Study, Mushaf and Free roam with the current one selected', async () => {
    useReaderSettings.setState({ layout: 'freeroam' });
    await render(<Switch />);
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(3);
    expect(screen.getByRole('radio', { name: copy.readerModeStudy }).props.accessibilityState.selected).toBe(false);
    expect(screen.getByRole('radio', { name: copy.readerLayoutMushaf }).props.accessibilityState.selected).toBe(false);
    expect(screen.getByRole('radio', { name: copy.readerModeFreeroam }).props.accessibilityState.selected).toBe(true);
  });

  it('choosing Mushaf sets the layout to mushaf', async () => {
    await render(<Switch />);
    await fireEvent.press(screen.getByRole('radio', { name: copy.readerLayoutMushaf }));
    expect(useReaderSettings.getState().layout).toBe('mushaf');
    await fireEvent.press(screen.getByRole('radio', { name: copy.readerModeFreeroam }));
    expect(useReaderSettings.getState().layout).toBe('freeroam');
    await fireEvent.press(screen.getByRole('radio', { name: copy.readerModeStudy }));
    expect(useReaderSettings.getState().layout).toBe('wordByWord');
  });

  it('the group is labelled Reading mode', async () => {
    await render(<Switch />);
    expect(screen.getByLabelText(copy.readingMode).props.accessibilityRole).toBe('radiogroup');
  });
});

describe('reading mode switch layout', () => {
  it('labels carry no line limit and each cell is at least 44 pt high', async () => {
    await render(<ReadingModeSwitch />);
    for (const label of [copy.readerModeStudy, copy.readerLayoutMushaf, copy.readerModeFreeroam]) {
      expect(screen.getByText(label).props.numberOfLines).toBeUndefined();
      expect(StyleSheet.flatten(screen.getByRole('radio', { name: label }).props.style).minHeight).toBeGreaterThanOrEqual(44);
    }
  });

  it('reserves 52 pt under the header', () => {
    expect(MODE_SWITCH_HEIGHT).toBe(52);
  });

  it('a switch that wraps to more lines reports its real height, and never less than 52', async () => {
    useReadingMode.setState({ height: MODE_SWITCH_HEIGHT });
    await render(<ReadingModeSwitch />);
    const wrap = screen.getByTestId('reading-mode-switch');
    await fireEvent(wrap, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 109.4 } } });
    expect(useReadingMode.getState().height).toBe(110);
    await fireEvent(wrap, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 40 } } });
    expect(useReadingMode.getState().height).toBe(52);
  });
});

describe('a mode switch keeps the ayah in view', () => {
  beforeEach(() => {
    clearCarriedPlace();
    setReadingPlaceSource(null);
  });

  it.each([
    ['React Native', ReadingModeSwitch],
    ['SwiftUI', ReadingModeSwitchSwift],
  ])('%s: choosing Mushaf carries the ayah on screen', async (_name, Switch) => {
    setReadingPlaceSource(() => ({ chapter: 2, verse: 150 }));
    await render(<Switch />);
    await fireEvent.press(screen.getByRole('radio', { name: copy.readerLayoutMushaf }));
    expect(useReaderSettings.getState().layout).toBe('mushaf');
    expect(useReadingMode.getState().carried).toEqual({ chapter: 2, verse: 150 });
  });

  it('with nothing reporting a place, nothing is carried', () => {
    changeReadingMode('mushaf');
    expect(useReadingMode.getState().carried).toBeNull();
    expect(useReaderSettings.getState().layout).toBe('mushaf');
  });

  it('the new mode opens on the carried ayah, ahead of the route ayah and page', () => {
    expect(startingPlace({ chapter: 2, verse: 150 }, 2, 1, 3)).toEqual({ verse: 150, page: undefined });
  });

  it('a place from another surah is ignored and the route values stand', () => {
    expect(startingPlace({ chapter: 3, verse: 9 }, 2, 7, 3)).toEqual({ verse: 7, page: 3 });
    expect(startingPlace(null, 2, undefined, undefined)).toEqual({ verse: undefined, page: undefined });
  });
});
