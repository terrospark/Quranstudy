import { ZOOM, clampZoom, hudText, isFixedPage, reflowFontSize, rubberBand, snapZoom } from '../zoom';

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

describe('rubberBand', () => {
  it('passes through zooms inside the range', () => {
    expect(rubberBand(1.7)).toBe(1.7);
    expect(rubberBand(ZOOM.min)).toBe(ZOOM.min);
    expect(rubberBand(ZOOM.max)).toBe(ZOOM.max);
  });

  it('stretches past the top but never by more than the overshoot', () => {
    expect(rubberBand(ZOOM.max + 0.2)).toBeGreaterThan(ZOOM.max);
    expect(rubberBand(ZOOM.max + 5)).toBeLessThanOrEqual(ZOOM.max + ZOOM.overshoot);
  });

  it('stops dead at the 15-line page when zooming out', () => {
    expect(rubberBand(ZOOM.min - 0.2)).toBe(ZOOM.min);
    expect(rubberBand(0)).toBe(ZOOM.min);
  });

  it('resists more the further it is pulled', () => {
    const first = rubberBand(ZOOM.max + 0.1) - ZOOM.max;
    const second = rubberBand(ZOOM.max + 0.2) - rubberBand(ZOOM.max + 0.1);
    expect(second).toBeLessThan(first);
  });
});

describe('hudText', () => {
  it('names the fixed page and otherwise gives a percentage', () => {
    expect(hudText(1, 15)).toBe('15-lines');
    expect(hudText(1.55, 15)).toBe('155%');
  });
});
