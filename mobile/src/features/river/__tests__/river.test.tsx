import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';
import { withRepeat } from 'react-native-reanimated';
import { haptics } from '../../../haptics';
import { contrast } from '../../../theme/contrast';
import { palette } from '../../../theme/palettes';
import { useA11y, useIsActive } from '../../../ui/a11y';
import type { StreamFill } from '../fill';
import { RIVER_HEIGHT, riverLayout } from '../layout';
import { RiverView, fillDash } from '../RiverView';
import { WeekDrops } from '../WeekDrops';

jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), success: jest.fn() } }));
jest.mock('../../../ui/a11y', () => ({
  useA11y: jest.fn(),
  useIsActive: jest.fn(),
  useGlassOn: () => false,
}));
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual<typeof import('react-native-reanimated')>('react-native-reanimated');
  return { ...actual, withRepeat: jest.fn(actual.withRepeat) };
});

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

/** The river's drawing is hidden from screen readers; the labels carry it. */
const hidden = { includeHiddenElements: true };

const fill = (done: number, goal: number, unit: StreamFill['unit'] = 'ayahs'): StreamFill => ({
  fraction: goal > 0 ? Math.min(done / goal, 1) : 0,
  done,
  goal,
  unit,
});

const family = [
  { id: 'l1', name: 'Omar', fill: fill(10, 10) },
  { id: 'l2', name: 'Yusuf', fill: fill(4, 10) },
  { id: 'l3', name: 'Maryam', fill: fill(1, 3, 'pages') },
];

beforeEach(() => {
  jest.clearAllMocks();
  (useA11y as jest.Mock).mockReturnValue({ reduceMotion: false, reduceTransparency: false });
  (useIsActive as jest.Mock).mockReturnValue(true);
});

describe('RiverView', () => {
  it('draws one stream per learner and outlines the active one', async () => {
    await render(<RiverView learners={family} activeId="l2" onPick={jest.fn()} />);
    expect(screen.getAllByTestId(/^stream-l\d$/, hidden)).toHaveLength(3);
    expect(screen.getByTestId('stream-outline-l2', hidden)).toBeTruthy();
    expect(screen.queryByTestId('stream-outline-l1', hidden)).toBeNull();
    expect(screen.queryByTestId('stream-outline-l3', hidden)).toBeNull();
    expect(screen.getByRole('button', { name: 'You · Yusuf, 4 of 10 ayat' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Omar, 10 of 10 ayat' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Maryam, 1 of 3 pages' })).toBeTruthy();
    // A full stream is solid; one not started is dotted.
    expect(screen.getByTestId('stream-fill-l1', hidden).props.strokeDasharray).toBeUndefined();
    expect(screen.queryByTestId('stream-dots-l1', hidden)).toBeNull();
    expect(screen.getByTestId('stream-dots-l3', hidden)).toBeTruthy();
  });

  it('picks a learner by tapping their label', async () => {
    const onPick = jest.fn();
    await render(<RiverView learners={family} activeId="l2" onPick={onPick} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Omar, 10 of 10 ayat' }));
    expect(onPick).toHaveBeenCalledWith('l1');
  });

  it('a one-learner account has one stream and no overflow label', async () => {
    await render(<RiverView learners={[family[1]]} activeId="l2" onPick={jest.fn()} />);
    expect(screen.getAllByTestId(/^stream-l\d$/, hidden)).toHaveLength(1);
    expect(screen.queryByTestId('river-overflow')).toBeNull();
  });

  it('groups learners past six as "+N"', async () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ id: `l${i}`, name: `N${i}`, fill: fill(0, 5) }));
    await render(<RiverView learners={many} activeId="l0" onPick={jest.fn()} />);
    expect(screen.getAllByTestId(/^stream-l\d$/, hidden)).toHaveLength(5);
    expect(screen.getByText('+3')).toBeTruthy();
  });

  it('reads "No daily goal yet" for a learner without a goal', async () => {
    await render(<RiverView learners={[{ id: 'l1', name: 'Omar', fill: null }]} activeId="l1" onPick={jest.fn()} />);
    expect(screen.getByRole('button', { name: 'You · Omar, No daily goal yet' })).toBeTruthy();
  });

  it('never starts the flow loop under Reduce Motion or when the tab is not active', async () => {
    const { rerender } = await render(<RiverView learners={family} activeId="l2" onPick={jest.fn()} />);
    expect(withRepeat).toHaveBeenCalledTimes(1);

    (withRepeat as jest.Mock).mockClear();
    (useIsActive as jest.Mock).mockReturnValue(false);
    await rerender(<RiverView learners={family} activeId="l2" onPick={jest.fn()} />);
    expect(withRepeat).not.toHaveBeenCalled();

    (useIsActive as jest.Mock).mockReturnValue(true);
    (useA11y as jest.Mock).mockReturnValue({ reduceMotion: true, reduceTransparency: false });
    await rerender(<RiverView learners={family} activeId="l2" onPick={jest.fn()} />);
    expect(withRepeat).not.toHaveBeenCalled();
  });

  it('plays success once when the active stream fills', async () => {
    const { rerender } = await render(<RiverView learners={family} activeId="l2" onPick={jest.fn()} />);
    expect(haptics.success).not.toHaveBeenCalled();
    const full = [family[0], { ...family[1], fill: fill(10, 10) }, family[2]];
    await act(async () => {
      await rerender(<RiverView learners={full} activeId="l2" onPick={jest.fn()} />);
    });
    expect(haptics.success).toHaveBeenCalledTimes(1);
    await rerender(<RiverView learners={full} activeId="l2" onPick={jest.fn()} />);
    expect(haptics.success).toHaveBeenCalledTimes(1);
  });

  it('holds the crossing while Today is hidden and plays it once on return', async () => {
    const { rerender } = await render(<RiverView learners={family} activeId="l2" onPick={jest.fn()} />);
    const full = [family[0], { ...family[1], fill: fill(10, 10) }, family[2]];
    (useIsActive as jest.Mock).mockReturnValue(false);
    await act(async () => {
      await rerender(<RiverView learners={full} activeId="l2" onPick={jest.fn()} />);
    });
    expect(haptics.success).not.toHaveBeenCalled();
    (useIsActive as jest.Mock).mockReturnValue(true);
    await act(async () => {
      await rerender(<RiverView learners={full} activeId="l2" onPick={jest.fn()} />);
    });
    expect(haptics.success).toHaveBeenCalledTimes(1);
    await rerender(<RiverView learners={full} activeId="l2" onPick={jest.fn()} />);
    expect(haptics.success).toHaveBeenCalledTimes(1);
  });

  it('does not celebrate a learner who first loads already complete', async () => {
    const loading = [family[0], { ...family[1], fill: null, unknown: true }, family[2]];
    const { rerender } = await render(<RiverView learners={loading} activeId="l2" onPick={jest.fn()} />);
    const full = [family[0], { ...family[1], fill: fill(10, 10) }, family[2]];
    await act(async () => {
      await rerender(<RiverView learners={full} activeId="l2" onPick={jest.fn()} />);
    });
    expect(haptics.success).not.toHaveBeenCalled();
  });

  it('keeps labels apart at font scale 1.3 with a long name, growing the river', async () => {
    const metrics = { width: 390, height: 844, scale: 3, fontScale: 1.3 };
    await act(async () => Dimensions.set({ window: metrics, screen: metrics }));
    try {
      const four = [
        { id: 'l1', name: 'Abdurrahman', fill: fill(4, 10) },
        { id: 'l2', name: 'Omar', fill: fill(10, 10) },
        { id: 'l3', name: 'Maryam', fill: fill(1, 3, 'pages') },
        { id: 'l4', name: 'Yusuf', fill: null },
      ];
      await render(<RiverView learners={four} activeId="l1" onPick={jest.fn()} />);
      const buttons = screen.getAllByRole('button');
      expect(buttons).toHaveLength(4);
      // Wrapped at 1.3x: the long name takes three lines, the others two.
      const measured = buttons.map((b) => (/Abdurrahman/.test(b.props.accessibilityLabel) ? 104 : 72));
      for (const [i, b] of buttons.entries()) {
        await act(async () => {
          fireEvent(b, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 110, height: measured[i] } } });
        });
      }
      const boxes = screen.getAllByRole('button').map((b, i) => {
        const st = StyleSheet.flatten(b.props.style);
        return { left: st.left as number, top: st.top as number, w: st.width as number, h: measured[i] };
      });
      for (let a = 0; a < boxes.length; a++) {
        for (let b = a + 1; b < boxes.length; b++) {
          const p = boxes[a];
          const q = boxes[b];
          const apart = p.left + p.w <= q.left || q.left + q.w <= p.left || p.top + p.h <= q.top || q.top + q.h <= p.top;
          expect({ a, b, apart }).toEqual({ a, b, apart: true });
        }
      }
      const lowest = Math.max(...boxes.map((b) => b.top + b.h));
      const canvas = StyleSheet.flatten(screen.getByTestId('river-canvas').props.style);
      expect(canvas.height).toBeGreaterThanOrEqual(RIVER_HEIGHT);
      expect(lowest).toBeLessThanOrEqual((canvas.height as number) - 50);
    } finally {
      const reset = { width: 390, height: 844, scale: 3, fontScale: 1 };
      await act(async () => Dimensions.set({ window: reset, screen: reset }));
    }
  });

  it('anchors the "+N" pill under the labels, not at a fixed spot', async () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ id: `l${i}`, name: `N${i}`, fill: fill(0, 5) }));
    await render(<RiverView learners={many} activeId="l0" onPick={jest.fn()} />);
    const pill = StyleSheet.flatten(screen.getByTestId('river-overflow').props.style);
    const tops = screen.getAllByRole('button').map((b) => StyleSheet.flatten(b.props.style).top as number);
    expect(pill.top).toBeGreaterThanOrEqual(Math.max(...tops) + 44);
    const last = riverLayout(8, 390).streams[4];
    expect((pill.left as number) + 22).toBeCloseTo(last.labelX, 0);
  });

  it('does not celebrate switching to a learner who is already full', async () => {
    const { rerender } = await render(<RiverView learners={family} activeId="l2" onPick={jest.fn()} />);
    await rerender(<RiverView learners={family} activeId="l1" onPick={jest.fn()} />);
    expect(haptics.success).not.toHaveBeenCalled();
  });
});

describe('WeekDrops', () => {
  const day = (i: number, status: 'done' | 'grace' | 'missed') => ({ date: `2026-11-0${i + 2}`, status });
  it('draws full, rest, missed and open drops', async () => {
    const days = [
      day(0, 'done'),
      day(1, 'done'),
      day(2, 'grace'),
      day(3, 'missed'),
      day(4, 'done'),
      day(5, 'done'),
      day(6, 'missed'),
    ];
    await render(<WeekDrops days={days} />);
    expect(screen.getAllByTestId('drop-full')).toHaveLength(4);
    expect(screen.getAllByTestId('drop-rest')).toHaveLength(1);
    expect(screen.getAllByTestId('drop-missed')).toHaveLength(1);
    expect(screen.getAllByTestId('drop-open')).toHaveLength(1);
    expect(screen.getByLabelText('4 of 7 days flowed this week, today still open')).toBeTruthy();
  });
});

describe('river colours', () => {
  it('streams, the active outline and drop strokes keep 3:1 against bg and surface, and label text 4.5:1 on its pill', () => {
    for (const family of ['noor', 'nightGold'] as const) {
      for (const dark of [true, false]) {
        const j = palette(family, dark);
        for (const c of [j.accent, j.stream2, j.stream3, j.outline]) {
          expect({ family, dark, c, ok: contrast(c, j.bg) >= 3 }).toEqual({ family, dark, c, ok: true });
        }
        // Label pills sit on surface: the active border (accent) and stream-coloured borders need 3:1 there too.
        for (const c of [j.accent, j.stream2, j.stream3]) {
          expect({ family, dark, c, onSurface: contrast(c, j.surface) >= 3 }).toEqual({ family, dark, c, onSurface: true });
        }
        for (const c of [j.ink, j.soft]) {
          expect({ family, dark, c, ok: contrast(c, j.surface) >= 4.5 }).toEqual({ family, dark, c, ok: true });
        }
      }
    }
  });
});

describe('stream geometry', () => {
  it('gives each stream its length: a straight line for one, a curve for several', () => {
    const one = riverLayout(1, 390);
    expect(one.streams[0].length).toBeCloseTo(250 - 20, 5);
    for (const s of riverLayout(3, 390).streams) {
      // A curve is never shorter than the chord from its start to the merge point (the middle one is straight).
      const [x, y] = s.d.split(' ').slice(1, 3).map(Number);
      expect(s.length).toBeGreaterThanOrEqual(Math.hypot(195 - x, 250 - y) - 0.01);
      expect(s.length).toBeLessThan(400);
    }
  });

  it('never draws a partial fill solid, even on a path with no length', () => {
    expect(fillDash(1, 200)).toBeUndefined();
    expect(fillDash(0, 200)).toBeNull();
    expect(fillDash(0.5, 200)).toBe('100 200');
    expect(fillDash(0.5, 0)).toBeNull();
    expect(fillDash(0.5, Number.NaN)).toBeNull();
  });
});
