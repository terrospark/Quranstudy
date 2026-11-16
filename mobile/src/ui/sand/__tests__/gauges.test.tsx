import { render, screen } from '@testing-library/react-native';
import { contrast } from '../../../theme/contrast';
import { palette } from '../../../theme/palettes';
import { arcPath, polar } from '../arc';
import { ArcGauge } from '../ArcGauge';
import { ProgressRing } from '../ProgressRing';

// Stop renders nothing in react-native-svg, so make it visible in the tree to read its colour.
jest.mock('react-native-svg', () => {
  const actual = jest.requireActual('react-native-svg');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createElement } = require('react');
  const Stop = (props: object) => createElement('Stop', props);
  return new Proxy(actual, { get: (t, k) => (k === 'Stop' ? Stop : t[k]) });
});

let mockReduce = true;
let mockDark = false;
jest.mock('../../../theme/theme', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { palette: pal } = require('../../../theme/palettes');
  return { useJariya: () => pal('paper', mockDark) };
});
jest.mock('../../a11y', () => ({
  useA11y: () => ({ reduceMotion: mockReduce, reduceTransparency: false }),
  useGlassOn: () => true,
}));

// Collect every gradient stop colour, in document order, from the rendered tree.
function stopColors(node: unknown): string[] {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(stopColors);
  const n = node as { props?: Record<string, unknown>; children?: unknown };
  const own = n.props && typeof n.props.stopColor === 'string' ? [n.props.stopColor] : [];
  return [...own, ...stopColors(n.children)];
}

describe('arcPath', () => {
  it("draws a quarter arc from 12 to 3 o'clock", () => {
    expect(arcPath(50, 50, 40, 0, 90)).toBe('M 50 10 A 40 40 0 0 1 90 50');
  });
  it('handles zero and full sweeps without NaN', () => {
    expect(arcPath(50, 50, 40, 0, 0)).not.toMatch(/NaN/);
    expect(arcPath(50, 50, 40, 0, NaN)).not.toMatch(/NaN/);
    const full = arcPath(50, 50, 40, 225, 400);
    expect(full).not.toMatch(/NaN/);
    expect(full.match(/A /g)).toHaveLength(2);
  });
});

describe('gauges', () => {
  beforeEach(() => {
    mockReduce = true;
    mockDark = false;
  });

  it.each([false, true])(
    'ArcGauge orb follows the theme and keeps the text readable (dark=%s)',
    async (dark) => {
      mockDark = dark;
      const j = palette('paper' as never, dark);
      await render(<ArcGauge value={0.5} centerTitle="t" centerCaption="c" />);
      const stops = stopColors(screen.toJSON());
      expect(stops[0]).toBe(j.card);
      expect(stops).toEqual([j.card, j.washes.practice[1], j.washes.practice[2]]);
      // The text sits on the centre and the middle stop; the rim is only decoration.
      expect(contrast(j.tealInk, stops[0])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(j.tealInk, stops[1])).toBeGreaterThanOrEqual(4.5);
    },
  );

  it('the gauge arc starts at 7:30 and sweeps 270 degrees to 4:30', () => {
    const c = 110;
    const r = 104;
    const d = arcPath(c, c, r, 225, 270);
    const nums = d.match(/-?\d+(\.\d+)?/g)!.map(Number);
    const [sx, sy, , , , , , ex, ey] = nums;
    const k = r * Math.SQRT1_2;
    expect(sx).toBeCloseTo(c - k, 0);
    expect(sy).toBeCloseTo(c + k, 0);
    expect(ex).toBeCloseTo(c + k, 0);
    expect(ey).toBeCloseTo(c + k, 0);
    expect(Math.abs(sx - polar(c, c, r, 225).x)).toBeLessThan(0.5);
    expect(d).toContain('A 104 104 0 1 1');
  });

  it('ProgressRing clamps value to 0..1 and labels itself', async () => {
    await render(<ProgressRing value={1.7} label="Al-Fatihah" />);
    const ring = screen.getByTestId('progress-ring');
    expect(ring.props.accessibilityRole).toBe('progressbar');
    expect(ring.props.accessibilityValue).toEqual({ min: 0, max: 100, now: 100 });
    await render(<ProgressRing value={0.43} label="Al-Fatihah" />);
    expect(screen.getByLabelText('Al-Fatihah, 43 percent')).toBeTruthy();
  });

  it('ArcGauge shows the title and caption and exposes progress', async () => {
    await render(<ArcGauge value={0.5} centerTitle="12 days" centerCaption="in a row" />);
    expect(screen.getByText('12 days')).toBeTruthy();
    expect(screen.getByText('in a row')).toBeTruthy();
    const g = screen.getByTestId('arc-gauge');
    expect(g.props.accessibilityRole).toBe('progressbar');
    expect(g.props.accessibilityValue).toEqual({ min: 0, max: 100, now: 50 });
    expect(g.props.accessibilityLabel).toBe('12 days, in a row');
  });

  it('ArcGauge value 0 and 1 render without NaN geometry', async () => {
    for (const value of [0, 1, NaN]) {
      await render(<ArcGauge value={value} centerTitle="t" centerCaption="c" />);
      const fill = screen.getByTestId('arc-gauge-fill');
      expect(JSON.stringify(fill.props)).not.toMatch(/NaN/);
    }
  });

  it('the fill is set directly under Reduce Motion', async () => {
    await render(<ArcGauge value={0.25} centerTitle="t" centerCaption="c" />);
    const fill = screen.getByTestId('arc-gauge-fill');
    const len = 104 * 1.5 * Math.PI;
    expect(Number(fill.props.strokeDashoffset)).toBeCloseTo(len * 0.75, 1);
  });
});
