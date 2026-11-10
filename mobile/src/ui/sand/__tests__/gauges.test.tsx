import { render, screen } from '@testing-library/react-native';
import { arcPath } from '../arc';
import { ArcGauge } from '../ArcGauge';
import { ProgressRing } from '../ProgressRing';

let mockReduce = true;
jest.mock('../../../theme/theme', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { palette: pal } = require('../../../theme/palettes');
  return { useJariya: () => pal('sand', false) };
});
jest.mock('../../a11y', () => ({
  useA11y: () => ({ reduceMotion: mockReduce, reduceTransparency: false }),
  useGlassOn: () => true,
}));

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
