import { ZOOM, clampZoom, isFixedPage, reflowFontSize, snapZoom } from '../zoom';

describe('freeroam zoom', () => {
  it('clamps to the zoom range', () => {
    expect(clampZoom(0.2)).toBe(ZOOM.min);
    expect(clampZoom(99)).toBe(ZOOM.max);
    expect(clampZoom(1.7)).toBe(1.7);
  });

  it('snaps a zoom within the snap band of 1 to exactly 1', () => {
    expect(snapZoom(1 + ZOOM.snapBand - 0.001)).toBe(1);
    expect(snapZoom(1 - ZOOM.snapBand + 0.001)).toBe(1);
    expect(snapZoom(1 + ZOOM.snapBand + 0.01)).toBeCloseTo(1 + ZOOM.snapBand + 0.01);
  });

  it('shows the fixed 15-line page only at minimum zoom', () => {
    expect(isFixedPage(ZOOM.min)).toBe(true);
    expect(isFixedPage(1.2)).toBe(false);
  });

  it('grows the reflow font linearly with zoom', () => {
    expect(reflowFontSize(1, 24)).toBe(24);
    expect(reflowFontSize(2, 24)).toBe(48);
  });
});
