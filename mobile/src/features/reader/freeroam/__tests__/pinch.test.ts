import { ZOOM } from '../zoom';
import { previewScaleFor, zoomReducer, type ZoomState } from '../usePinchReflow';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const at = (zoom: number, showFixedLabel = false): ZoomState => ({ zoom, showFixedLabel });

describe('zoomReducer', () => {
  it('snaps a pinch ending at 1.03 to exactly 1 and shows the 15-lines label', () => {
    expect(zoomReducer(at(1.5), { type: 'commit', zoom: 1.03 })).toEqual({ zoom: 1, showFixedLabel: true });
  });

  it('keeps a reflowed zoom without the label', () => {
    expect(zoomReducer(at(1), { type: 'commit', zoom: 1.8 })).toEqual({ zoom: 1.8, showFixedLabel: false });
  });

  it('clamps a pinch past either end of the range', () => {
    expect(zoomReducer(at(1), { type: 'commit', zoom: 9 }).zoom).toBe(ZOOM.max);
    expect(zoomReducer(at(1.5), { type: 'commit', zoom: 0.2 }).zoom).toBe(ZOOM.min);
  });

  it('double-tap on the fixed page goes to the double-tap zoom', () => {
    expect(zoomReducer(at(1), { type: 'doubleTap' }).zoom).toBe(ZOOM.doubleTap);
  });

  it('double-tap at any reflowed zoom returns to the fixed page', () => {
    expect(zoomReducer(at(ZOOM.fixedPageBelow + 0.01), { type: 'doubleTap' })).toEqual({ zoom: 1, showFixedLabel: true });
    expect(zoomReducer(at(2.4), { type: 'doubleTap' }).zoom).toBe(1);
  });

  it('hides the label on request', () => {
    expect(zoomReducer(at(1, true), { type: 'hideLabel' })).toEqual({ zoom: 1, showFixedLabel: false });
  });
});

describe('previewScaleFor', () => {
  it('scales the preview by the ratio of target to committed zoom', () => {
    expect(previewScaleFor(false, 1.5, 1)).toBeCloseTo(1.5);
  });

  it('has no preview scale with reduce motion', () => {
    expect(previewScaleFor(true, 1.5, 1)).toBe(1);
  });
});
