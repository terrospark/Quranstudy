import { memo } from 'react';

/**
 * On-device calibration of the baked width tables is DISABLED.
 *
 * The anchors were Text nodes measured off-screen at left:-10000. On some Android builds those
 * onLayout widths came back clipped, producing a native/baked scale < 1 — which made the fitted
 * font too large and clipped the first/last words of a line (reported as "missing words"). The
 * baked RAQM widths are already within ~1% of native shaping, and the fit's 7% safety margin
 * absorbs that, so no runtime calibration is needed.
 *
 * The component stays mounted (rendering nothing) so MushafPager's structure and the module API
 * are unchanged. Re-enable only with a reliable, in-bounds measurement surface and a device
 * calibration pass.
 */
export const MushafWidthCalibrator = memo(function MushafWidthCalibrator(_props: { family: string }) {
  return null;
});
