import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet, Text } from 'react-native';
import { useReducedMotion, withRepeat, withSpring, withTiming } from 'react-native-reanimated';

import { copy } from '../../../copy';
import { shellText } from '../../reader/text/shell';
import { HintBubble } from '../HintBubble';
import { HintPulse } from '../HintPulse';
import { swiftPulse, useBeat } from '../swiftPulse';

jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual<typeof import('react-native-reanimated')>('react-native-reanimated');
  return {
    ...actual,
    __esModule: true,
    default: actual.default,
    useReducedMotion: jest.fn(() => false),
    withTiming: jest.fn(actual.withTiming),
    withSpring: jest.fn(actual.withSpring),
    withRepeat: jest.fn(actual.withRepeat),
  };
});
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const reduced = (on: boolean) => (useReducedMotion as jest.Mock).mockReturnValue(on);
const hidden = { includeHiddenElements: true };

function bubble(props: Partial<React.ComponentProps<typeof HintBubble>> = {}) {
  return (
    <HintBubble id="reader.listen" title="Listen" body="Tap play to hear it." phase="show" onNotNow={() => {}} {...props} />
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  reduced(false);
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
});

describe('HintBubble', () => {
  it('shows the title and the body', async () => {
    await render(bubble());
    expect(screen.getByText('Listen')).toBeTruthy();
    expect(screen.getByText('Tap play to hear it.')).toBeTruthy();
    expect(screen.getByTestId('hint-reader.listen')).toBeTruthy();
  });

  it('works without a title', async () => {
    await render(bubble({ title: undefined }));
    expect(screen.getByText('Tap play to hear it.')).toBeTruthy();
    expect(screen.queryByText('Listen')).toBeNull();
  });

  it('Not now and Skip tips call their handlers, with the app wording', async () => {
    const onNotNow = jest.fn();
    const onStopAll = jest.fn();
    await render(bubble({ onNotNow, onStopAll }));
    expect(screen.getByText(copy.hintNotNow)).toBeTruthy();
    expect(screen.getByText(shellText.skipTips)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('hint-reader.listen-not-now'));
    expect(onNotNow).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByTestId('hint-reader.listen-stop'));
    expect(onStopAll).toHaveBeenCalledTimes(1);
  });

  it('has no Skip tips button without onStopAll', async () => {
    await render(bubble());
    expect(screen.queryByTestId('hint-reader.listen-stop')).toBeNull();
    expect(screen.getByTestId('hint-reader.listen-not-now')).toBeTruthy();
  });

  it('keeps both buttons at least 44 pt tall and named for the screen reader', async () => {
    await render(bubble({ onStopAll: () => {} }));
    for (const suffix of ['not-now', 'stop']) {
      const button = screen.getByTestId(`hint-reader.listen-${suffix}`);
      expect(button.props.accessibilityRole).toBe('button');
      expect(typeof button.props.accessibilityLabel).toBe('string');
      expect(button.props.accessibilityLabel.length).toBeGreaterThan(0);
      const flat = Object.assign({}, ...[button.props.style].flat(5).filter(Boolean));
      expect(flat.minHeight).toBeGreaterThanOrEqual(44);
    }
  });

  it("phase 'done' swaps the buttons for a tick", async () => {
    await render(bubble({ phase: 'done', onStopAll: () => {} }));
    expect(screen.getByTestId('hint-reader.listen-tick', hidden)).toBeTruthy();
    expect(screen.queryByTestId('hint-reader.listen-not-now', hidden)).toBeNull();
    expect(screen.queryByTestId('hint-reader.listen-stop', hidden)).toBeNull();
  });

  it('no tick while showing', async () => {
    await render(bubble());
    expect(screen.queryByTestId('hint-reader.listen-tick', hidden)).toBeNull();
  });

  it('dots: `done` filled out of `total`', async () => {
    await render(bubble({ progress: { done: 2, total: 6 } }));
    const dots = screen.getByTestId('hint-reader.listen-dots');
    expect(dots).toBeTruthy();
    expect(screen.getAllByTestId('hint-reader.listen-dot-filled')).toHaveLength(2);
    expect(screen.getAllByTestId('hint-reader.listen-dot-empty')).toHaveLength(4);
  });

  it('no dots without progress', async () => {
    await render(bubble());
    expect(screen.queryByTestId('hint-reader.listen-dots')).toBeNull();
  });

  it('draws an arrow only when asked, centred without x', async () => {
    await render(bubble());
    expect(screen.queryByTestId('hint-reader.listen-arrow')).toBeNull();
    await render(bubble({ arrow: { side: 'bottom' } }));
    expect(screen.getByTestId('hint-reader.listen-arrow')).toBeTruthy();
  });

  it('puts the arrow x points from the bubble left edge, whatever the reading direction', async () => {
    await render(bubble({ arrow: { side: 'top', x: 100 } }));
    const flatOf = (el: { props: { style?: unknown } }) => Object.assign({}, ...[el.props.style].flat(5).filter(Boolean));
    const tip = flatOf(screen.getByTestId('hint-reader.listen-arrow-tip'));
    // The track is forced left to right, so `marginStart` there is the physical left, and unlike
    // `marginLeft` it does not depend on how the root's left/right swap is applied.
    expect(tip.marginStart).toBe(94); // 100 minus half the 12 pt arrow
    expect(tip.marginLeft).toBeUndefined();
    expect(flatOf(screen.getByTestId('hint-reader.listen-arrow')).direction).toBe('ltr');
  });

  it('takes its own touches while showing, so a tap on it never reaches the page behind', async () => {
    await render(bubble());
    expect(screen.getByTestId('hint-reader.listen').props.pointerEvents).toBe('auto');
  });

  it("lets touches through once done, when it is only a tick on its way out", async () => {
    await render(bubble({ phase: 'done' }));
    expect(screen.getByTestId('hint-reader.listen', hidden).props.pointerEvents).toBe('none');
  });

  it('draws the tap motif inside the bubble', async () => {
    await render(bubble({ id: 'reader.ayah', motif: 'tap' }));
    expect(screen.getByTestId('hint-reader.ayah-motif', hidden)).toBeTruthy();
    await render(bubble({ id: 'reader.mode' }));
    expect(screen.queryByTestId('hint-reader.mode-motif', hidden)).toBeNull();
  });

  it('announces its text once when it appears, not on re-render', async () => {
    const view = await render(bubble());
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledTimes(1);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith('Listen. Tap play to hear it.');
    await view.rerender(bubble({ progress: { done: 1, total: 6 } }));
    await view.rerender(bubble({ phase: 'done' }));
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledTimes(1);
  });

  it('announces just the body when there is no title', async () => {
    await render(bubble({ title: undefined }));
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith('Tap play to hear it.');
  });

  it('enters with a 220 ms fade and slide', async () => {
    await render(bubble());
    const durations = (withTiming as jest.Mock).mock.calls.map((c) => c[1]?.duration);
    expect(durations).toContain(220);
  });

  it('with Reduce Motion there is no entering animation and the tick has no spring', async () => {
    reduced(true);
    const view = await render(bubble());
    expect(withTiming).not.toHaveBeenCalled();
    expect(withSpring).not.toHaveBeenCalled();
    await view.rerender(bubble({ phase: 'done' }));
    expect(screen.getByTestId('hint-reader.listen-tick', hidden)).toBeTruthy();
    expect(withSpring).not.toHaveBeenCalled();
    expect(withTiming).not.toHaveBeenCalled();
  });

  it('the tick springs in without Reduce Motion', async () => {
    await render(bubble({ phase: 'done' }));
    expect(withSpring).toHaveBeenCalled();
  });
});

describe('HintPulse', () => {
  it('renders its children untouched and no ring when off', async () => {
    await render(
      <HintPulse on={false}>
        <Text>play</Text>
      </HintPulse>,
    );
    expect(screen.getByText('play')).toBeTruthy();
    expect(screen.queryByTestId('hint-pulse-ring')).toBeNull();
    expect(withRepeat).not.toHaveBeenCalled();
  });

  it('breathes 1 to 1.06 over 900 ms with a ring when on', async () => {
    await render(
      <HintPulse on>
        <Text>play</Text>
      </HintPulse>,
    );
    expect(screen.getByTestId('hint-pulse-ring')).toBeTruthy();
    expect(withRepeat).toHaveBeenCalled();
    const timing = (withTiming as jest.Mock).mock.calls.find((c) => c[0] === 1.06);
    expect(timing?.[1].duration).toBe(900);
  });

  it('inside: the ring stays within the control and the control is not scaled', async () => {
    await render(
      <HintPulse on inside>
        <Text>mode</Text>
      </HintPulse>,
    );
    const ring = StyleSheet.flatten(screen.getByTestId('hint-pulse-ring').props.style);
    expect([ring.top, ring.bottom, ring.start, ring.end]).toEqual([0, 0, 0, 0]);
    expect((withTiming as jest.Mock).mock.calls.find((c) => c[0] === 1.06)).toBeUndefined();
    expect(withRepeat).toHaveBeenCalled();
  });

  it('draws the ring in the colour it is given, for a control that sits on the accent colour', async () => {
    await render(
      <HintPulse on inside color="#fefefe">
        <Text>mode</Text>
      </HintPulse>,
    );
    expect(StyleSheet.flatten(screen.getByTestId('hint-pulse-ring').props.style).borderColor).toBe('#fefefe');
  });

  it('keeps its children mounted when it turns on', async () => {
    const view = await render(
      <HintPulse on={false}>
        <Text>play</Text>
      </HintPulse>,
    );
    const before = screen.getByText('play');
    await view.rerender(
      <HintPulse on>
        <Text>play</Text>
      </HintPulse>,
    );
    expect(screen.getByText('play')).toBe(before);
  });

  it('with Reduce Motion shows a still ring and runs no animation', async () => {
    reduced(true);
    await render(
      <HintPulse on>
        <Text>play</Text>
      </HintPulse>,
    );
    expect(screen.getByTestId('hint-pulse-ring')).toBeTruthy();
    expect(withRepeat).not.toHaveBeenCalled();
    expect(withTiming).not.toHaveBeenCalled();
  });
});

describe('swiftPulse', () => {
  const types = (mods: { $type: string }[]) => mods.map((m) => m.$type);

  it('is empty when off', () => {
    expect(swiftPulse(false, false)).toEqual([]);
    expect(swiftPulse(false, true, true)).toEqual([]);
  });

  it('with Reduce Motion is a still ring: no animation, no scale', () => {
    const mods = swiftPulse(true, true) as unknown as { $type: string }[];
    expect(mods.length).toBeGreaterThan(0);
    expect(types(mods)).not.toContain('animation');
    expect(types(mods)).not.toContain('scaleEffect');
    expect(types(mods)).toContain('strokeBorder');
  });

  it('otherwise a ring plus a scale that animates between two values as the beat flips', () => {
    const off = swiftPulse(true, false, false) as unknown as { $type: string; params: unknown[] }[];
    const on = swiftPulse(true, false, true) as unknown as { $type: string; params: unknown[] }[];
    expect(types(off)).toEqual(expect.arrayContaining(['strokeBorder', 'scaleEffect', 'animation']));
    expect(off.find((m) => m.$type === 'scaleEffect')?.params).toEqual([1]);
    expect(on.find((m) => m.$type === 'scaleEffect')?.params).toEqual([1.06]);
    expect(on.find((m) => m.$type === 'animation')?.params[1]).toBe(true);
    expect(off.find((m) => m.$type === 'animation')?.params[1]).toBe(false);
  });
});

describe('useBeat', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('flips every 900 ms while on and stays false when off', async () => {
    const { result, rerender } = await renderHook((p: { on: boolean }) => useBeat(p.on), { initialProps: { on: false } });
    expect(result.current).toBe(false);
    await act(async () => {
      jest.advanceTimersByTime(2000);
    });
    expect(result.current).toBe(false);
    await rerender({ on: true });
    await act(async () => {
      jest.advanceTimersByTime(900);
    });
    expect(result.current).toBe(true);
    await act(async () => {
      jest.advanceTimersByTime(900);
    });
    expect(result.current).toBe(false);
    await rerender({ on: false });
    await act(async () => {
      jest.advanceTimersByTime(900);
    });
    expect(result.current).toBe(false);
  });
});
