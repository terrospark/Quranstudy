import { fireEvent, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { ReaderDock, ReaderDockSwift, ReaderRail, type ReaderDockProps } from '..';
import { PILL_EDGE, foldedPill } from '../ReaderDock';
import { DOCK_BOTTOM_GAP, MUSHAF_CHROME, PAGE_BOTTOM_GAP } from '../../mushafLayout';
import { quranLtr } from '../../../../ui/quranDirection';
import { SCHEMES, draw } from '../__fixtures__/harness';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn(), warn: jest.fn() } }));

function handlers() {
  return {
    onToggleMotion: jest.fn(),
    onToggleWords: jest.fn(),
    onToggleMeaning: jest.fn(),
    onPlayPause: jest.fn(),
    onTogglePanel: jest.fn(),
    onListen: jest.fn(),
    onMic: jest.fn(),
  };
}

const base = (h: ReturnType<typeof handlers>): ReaderDockProps => ({
  motion: 'pages',
  meaningOn: false,
  playState: 'idle',
  panelOpen: false,
  micAvailable: true,
  ...h,
});

const press = async (name: string) => fireEvent.press(screen.getByRole('button', { name }));

describe.each(SCHEMES)('ReaderDock (%s)', (scheme) => {
  it('fires every handler', async () => {
    const h = handlers();
    await draw(<ReaderDock {...base(h)} />, scheme);
    await press('Turning pages. Switch to scroll');
    await press('Meaning');
    await press('Play recitation');
    await press('Page and text options');
    await press('Listen');
    await press('Speak a command');
    expect(h.onToggleMotion).toHaveBeenCalledTimes(1);
    expect(h.onToggleMeaning).toHaveBeenCalledTimes(1);
    expect(h.onPlayPause).toHaveBeenCalledTimes(1);
    expect(h.onTogglePanel).toHaveBeenCalledTimes(1);
    expect(h.onListen).toHaveBeenCalledTimes(1);
    expect(h.onMic).toHaveBeenCalledTimes(1);
    expect(h.onToggleWords).not.toHaveBeenCalled();
    expect(screen.getByText('Pages')).toBeTruthy();
    expect(screen.getByText('Aa')).toBeTruthy();
    expect(screen.getByLabelText('Reader controls')).toBeTruthy();
  });

  it('reports selected, expanded and play states', async () => {
    const h = handlers();
    await draw(<ReaderDock {...base(h)} motion="scroll" meaningOn panelOpen playState="playing" />, scheme);
    expect(screen.getByRole('button', { name: 'Scrolling. Switch to pages' })).toBeTruthy();
    expect(screen.getByText('Scroll')).toBeTruthy();
    expect(screen.getByTestId('dock-meaning').props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByTestId('dock-panel').props.accessibilityState).toEqual({ expanded: true });
    expect(screen.getByRole('button', { name: 'Pause recitation' })).toBeTruthy();
  });

  it('shows a spinner while loading and blocks a disabled play', async () => {
    const h = handlers();
    await draw(<ReaderDock {...base(h)} playState="loading" playDisabled />, scheme);
    const play = screen.getByTestId('dock-play');
    expect(play.props.accessibilityLabel).toBe('Loading recitation');
    expect(play.props.accessibilityState).toEqual({ disabled: true, busy: true });
    expect(screen.getByTestId('dock-play-loading')).toBeTruthy();
    await fireEvent.press(play);
    expect(h.onPlayPause).not.toHaveBeenCalled();
  });

  it('leaves out what is unavailable', async () => {
    const h = handlers();
    await draw(
      <ReaderDock {...base(h)} motionAvailable={false} meaningAvailable={false} listenAvailable={false} micAvailable={false} />,
      scheme,
    );
    expect(screen.queryByTestId('dock-motion')).toBeNull();
    expect(screen.queryByTestId('dock-words')).toBeNull();
    expect(screen.queryByTestId('dock-meaning')).toBeNull();
    expect(screen.queryByTestId('dock-listen')).toBeNull();
    expect(screen.queryByTestId('dock-mic')).toBeNull();
    expect(screen.getByTestId('dock-play')).toBeTruthy();
    expect(screen.getByTestId('dock-panel')).toBeTruthy();
  });

  it('draws Words in Study, and the panel in place of the mic', async () => {
    const h = handlers();
    await draw(<ReaderDock {...base(h)} wordsAvailable wordsOn panel={<Text>panel body</Text>} />, scheme);
    expect(screen.queryByTestId('dock-motion')).toBeNull();
    expect(screen.getByTestId('dock-words').props.accessibilityState).toEqual({ selected: true });
    await press('Words');
    expect(h.onToggleWords).toHaveBeenCalledTimes(1);
    expect(screen.getByText('panel body')).toBeTruthy();
    expect(screen.queryByTestId('dock-mic')).toBeNull();
  });

  it('hides from touch and the screen reader when not revealed, and fits 320pt', async () => {
    const h = handlers();
    await draw(<ReaderDock {...base(h)} revealed={false} />, scheme, 320);
    expect(screen.getByTestId('dock-play', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByTestId('dock-play')).toBeNull();
    expect(screen.queryByTestId('reader-dock-pill', { includeHiddenElements: true })).toBeNull();
  });

  it('folds into a pill with Play and Show toolbar when it has somewhere to expand to', async () => {
    const h = handlers();
    const onExpand = jest.fn();
    await draw(<ReaderDock {...base(h)} revealed={false} onExpand={onExpand} playState="playing" />, scheme, 320);
    // Only the pill's controls are reachable; the full dock's are hidden.
    expect(screen.getAllByTestId('dock-play')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Meaning' })).toBeNull();
    await press('Pause recitation');
    expect(h.onPlayPause).toHaveBeenCalledTimes(1);
    await press('Show toolbar');
    expect(onExpand).toHaveBeenCalledTimes(1);
  });

  // The pill used to be 56pt tall and sat over the page's last line of Quran text.
  it('on a Mushaf page the folded pill fits the page footer strip, clear of the last line', async () => {
    const pill = foldedPill(true);
    // Measured in a browser: the glass border adds 1pt above and below the padding.
    const height = pill.button + 2 * (pill.pad + PILL_EDGE);
    expect(height).toBeLessThanOrEqual(MUSHAF_CHROME.normal.footer);
    // Its bottom edge is the page's bottom edge: the dock sits DOCK_BOTTOM_GAP above the safe area, the page PAGE_BOTTOM_GAP.
    expect(DOCK_BOTTOM_GAP + pill.bottom).toBe(PAGE_BOTTOM_GAP);
    // Small on screen, still a full-size target.
    expect(pill.button + 2 * pill.slop).toBeGreaterThanOrEqual(44);

    await draw(<ReaderDock {...base(handlers())} revealed={false} onExpand={jest.fn()} />, scheme);
    const play = StyleSheet.flatten(screen.getByTestId('dock-play').props.style);
    expect(play.width).toBe(pill.button);
    expect(play.height).toBe(pill.button);
    expect(StyleSheet.flatten(screen.getByTestId('reader-dock-pill-row').props.style).bottom).toBe(pill.bottom);
  });

  it('keeps the full-size pill where there is no printed page under it', async () => {
    expect(foldedPill(false)).toEqual({ button: 44, pad: 6, bottom: 8, slop: 0 });
    await draw(<ReaderDock {...base(handlers())} motion="scroll" revealed={false} onExpand={jest.fn()} />, scheme);
    expect(StyleSheet.flatten(screen.getByTestId('dock-play').props.style).width).toBe(44);
  });

  it('keeps the pill out of reach while the full dock shows', async () => {
    const h = handlers();
    await draw(<ReaderDock {...base(h)} onExpand={jest.fn()} />, scheme);
    expect(screen.queryByRole('button', { name: 'Show toolbar' })).toBeNull();
    expect(screen.getAllByTestId('dock-play')).toHaveLength(1);
  });
});

describe.each(SCHEMES)('ReaderDockSwift (%s)', (scheme) => {
  it('fires every handler', async () => {
    const h = handlers();
    await draw(<ReaderDockSwift {...base(h)} />, scheme);
    await press('Turning pages. Switch to scroll');
    await press('Meaning');
    await press('Play recitation');
    await press('Page and text options');
    await press('Listen');
    await press('Speak a command');
    for (const fn of [h.onToggleMotion, h.onToggleMeaning, h.onPlayPause, h.onTogglePanel, h.onListen, h.onMic]) {
      expect(fn).toHaveBeenCalledTimes(1);
    }
    expect(screen.getAllByTestId('swiftui-host').length).toBe(2);
    expect(screen.getAllByTestId('swiftui-host')[0].props.colorScheme).toBe(scheme);
  });

  it('carries the selected trait, the play states and the disabled state', async () => {
    const h = handlers();
    const view = await draw(<ReaderDockSwift {...base(h)} meaningOn playState="playing" />, scheme);
    const traits = (name: string) =>
      (screen.getByRole('button', { name }).props.modifiers as { $type: string }[]).some(
        (m) => m.$type === 'accessibilityAddTraits',
      );
    expect(traits('Meaning')).toBe(true);
    expect(traits('Page and text options')).toBe(false);
    expect(screen.getByRole('button', { name: 'Pause recitation' })).toBeTruthy();

    await view.rerender(<ReaderDockSwift {...base(h)} playState="loading" playDisabled />);
    const play = screen.getByLabelText('Loading recitation');
    expect(play.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(play);
    expect(h.onPlayPause).not.toHaveBeenCalled();
  });

  it('leaves out what is unavailable', async () => {
    const h = handlers();
    await draw(
      <ReaderDockSwift {...base(h)} motionAvailable={false} meaningAvailable={false} listenAvailable={false} micAvailable={false} />,
      scheme,
    );
    for (const name of ['Turning pages. Switch to scroll', 'Meaning', 'Listen', 'Speak a command', 'Words']) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
    expect(screen.getAllByTestId('swiftui-host').length).toBe(1);
    expect(screen.getByRole('button', { name: 'Play recitation' })).toBeTruthy();
  });
});

describe.each(SCHEMES)('ReaderRail (%s)', (scheme) => {
  it('fires every handler and stays on the left', async () => {
    const h = handlers();
    await draw(<ReaderRail {...base(h)} />, scheme, 1180);
    await press('Turning pages. Switch to scroll');
    await press('Meaning');
    await press('Play recitation');
    await press('Page and text options');
    await press('Listen');
    await press('Speak a command');
    for (const fn of [h.onToggleMotion, h.onToggleMeaning, h.onPlayPause, h.onTogglePanel, h.onListen, h.onMic]) {
      expect(fn).toHaveBeenCalledTimes(1);
    }
    let node = screen.getByTestId('dock-play').parent;
    let pinned = false;
    while (node) {
      const flat = [node.props.style].flat(Infinity).filter(Boolean) as { direction?: string; paddingLeft?: number }[];
      if (flat.some((s) => s.direction === quranLtr.direction) && flat.some((s) => s.paddingLeft === 16)) pinned = true;
      node = node.parent;
    }
    expect(pinned).toBe(true);
  });

  it('turns the Aa slot into the tajweed switch when asked', async () => {
    const h = handlers();
    const onToggleTajweed = jest.fn();
    await draw(<ReaderRail {...base(h)} tajweedOn onToggleTajweed={onToggleTajweed} micAvailable={false} motionAvailable={false} />, scheme);
    expect(screen.queryByTestId('dock-panel')).toBeNull();
    expect(screen.queryByTestId('dock-mic')).toBeNull();
    expect(screen.queryByTestId('dock-motion')).toBeNull();
    expect(screen.getByTestId('dock-tajweed').props.accessibilityState).toEqual({ selected: true });
    await press('Tajweed');
    expect(onToggleTajweed).toHaveBeenCalledTimes(1);
  });
});

describe('where the mic stands', () => {
  it('is on the bar on a printed page, so it hides no line', async () => {
    await draw(<ReaderDock {...base(handlers())} />, 'light');
    expect(screen.getByText('Speak')).toBeTruthy();
    expect(screen.getAllByTestId('dock-mic')).toHaveLength(1);
  });

  it('floats above the bar while the text scrolls', async () => {
    await draw(<ReaderDock {...base(handlers())} motion="scroll" />, 'light');
    expect(screen.queryByText('Speak')).toBeNull();
    expect(screen.getAllByTestId('dock-mic')).toHaveLength(1);
  });
});
