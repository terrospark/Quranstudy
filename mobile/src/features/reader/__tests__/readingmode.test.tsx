import { StyleSheet } from 'react-native';
import { fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { copy } from '../../../copy';
import { MODE_SWITCH_HEIGHT,
  ReadingModeSwitch,
  changeMushafMotion,
  changeReadingMode,
  clearCarriedPlace,
  setReadingPlaceSource,
  startingPlace,
  useModeSwitchTone,
  useReadingMode,
} from '../ReadingModeSwitch';
import { ReadingModeSwitchSwift } from '../swift/ReadingModeSwitchSwift';
import { useReaderSettings, type ReaderSettings } from '../readerSettings';

jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn(), warn: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

beforeEach(() => useReaderSettings.setState({ layout: 'wordByWord', mushafMotion: 'pages', motionChosen: false }));

describe.each([
  ['React Native', ReadingModeSwitch],
  ['SwiftUI', ReadingModeSwitchSwift],
])('reading mode switch (%s)', (_name, Switch) => {
  it('shows Mushaf then Study, with the current one selected', async () => {
    useReaderSettings.setState({ layout: 'mushaf' });
    await render(<Switch />);
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(2);
    expect(radios[0]).toBe(screen.getByRole('radio', { name: copy.readerLayoutMushaf }));
    expect(radios[1]).toBe(screen.getByRole('radio', { name: copy.readerModeStudy }));
    expect(radios[0].props.accessibilityState.selected).toBe(true);
    expect(radios[1].props.accessibilityState.selected).toBe(false);
    expect(screen.queryByRole('radio', { name: copy.readerModeFreeroam })).toBeNull();
  });

  it('the scrolling Mushaf still shows Mushaf selected', async () => {
    useReaderSettings.setState({ layout: 'mushaf', mushafMotion: 'scroll' });
    await render(<Switch />);
    expect(screen.getByRole('radio', { name: copy.readerLayoutMushaf }).props.accessibilityState.selected).toBe(true);
  });

  it('choosing Mushaf sets the layout to mushaf', async () => {
    await render(<Switch />);
    await fireEvent.press(screen.getByRole('radio', { name: copy.readerLayoutMushaf }));
    expect(useReaderSettings.getState().layout).toBe('mushaf');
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
    for (const label of [copy.readerModeStudy, copy.readerLayoutMushaf]) {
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

  it('changing how the Mushaf moves carries the ayah on screen and records the choice', () => {
    useReaderSettings.setState({ layout: 'mushaf' });
    setReadingPlaceSource(() => ({ chapter: 18, verse: 60 }));
    changeMushafMotion('scroll');
    expect(useReaderSettings.getState()).toMatchObject({ layout: 'mushaf', mushafMotion: 'scroll', motionChosen: true });
    expect(useReadingMode.getState().carried).toEqual({ chapter: 18, verse: 60 });
  });

  it('confirming the movement already in use records the choice and keeps an earlier carried place', () => {
    useReaderSettings.setState({ layout: 'mushaf' });
    useReadingMode.setState({ carried: { chapter: 2, verse: 150 } });
    setReadingPlaceSource(() => ({ chapter: 2, verse: 1 }));
    changeMushafMotion('pages');
    expect(useReaderSettings.getState()).toMatchObject({ mushafMotion: 'pages', motionChosen: true });
    expect(useReadingMode.getState().carried).toEqual({ chapter: 2, verse: 150 });
  });

  it('the new mode opens on the carried ayah, ahead of the route ayah and page', () => {
    expect(startingPlace({ chapter: 2, verse: 150 }, 2, 1, 3)).toEqual({ verse: 150, page: undefined });
  });

  it('a place from another surah is ignored and the route values stand', () => {
    expect(startingPlace({ chapter: 3, verse: 9 }, 2, 7, 3)).toEqual({ verse: 7, page: 3 });
    expect(startingPlace(null, 2, undefined, undefined)).toEqual({ verse: undefined, page: undefined });
  });
});

describe('the switch takes the app look, not the Mushaf style', () => {
  it('matches Study on the paged Mushaf and stains glass in the app colour on the scroll', async () => {
    const toneOf = async (state: Partial<ReaderSettings>) => {
      useReaderSettings.setState(state);
      const { result } = await renderHook(() => useModeSwitchTone());
      return result.current;
    };
    const study = await toneOf({ layout: 'wordByWord', mushafMotion: 'scroll' });
    const pages = await toneOf({ layout: 'mushaf', mushafMotion: 'pages' });
    const scroll = await toneOf({ layout: 'mushaf', mushafMotion: 'scroll' });
    expect(pages).toEqual(study);
    expect(scroll.track).not.toBe(study.track);
    useReaderSettings.setState({ mushafStyle: 'green' });
    const green = await toneOf({ layout: 'mushaf', mushafMotion: 'scroll' });
    useReaderSettings.setState({ mushafStyle: 'night' });
    const night = await toneOf({ layout: 'mushaf', mushafMotion: 'scroll' });
    expect(green).toEqual(night);
  });
});
