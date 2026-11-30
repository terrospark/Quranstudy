const rad = (deg: number) => (deg * Math.PI) / 180;
const f = (n: number) => Number(n.toFixed(3));

/** Point on a circle, `deg` clockwise from 12 o'clock. */
export function polar(cx: number, cy: number, r: number, deg: number) {
  return { x: f(cx + r * Math.sin(rad(deg))), y: f(cy - r * Math.cos(rad(deg))) };
}

/**
 * SVG path for an arc starting `startDeg` clockwise from 12 o'clock and sweeping `sweepDeg` clockwise.
 * A sweep of 360 or more draws a full circle (two half arcs); a sweep of 0 or less, or a non-finite
 * input, draws a single point so the path is always valid.
 */
export function arcPath(cx: number, cy: number, r: number, startDeg: number, sweepDeg: number): string {
  const sweep = Number.isFinite(sweepDeg) ? Math.max(0, sweepDeg) : 0;
  const start = polar(cx, cy, r, startDeg);
  if (sweep >= 360) {
    const mid = polar(cx, cy, r, startDeg + 180);
    return `M ${start.x} ${start.y} A ${r} ${r} 0 1 1 ${mid.x} ${mid.y} A ${r} ${r} 0 1 1 ${start.x} ${start.y}`;
  }
  if (sweep === 0) return `M ${start.x} ${start.y} L ${start.x} ${start.y}`;
  const end = polar(cx, cy, r, startDeg + sweep);
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${sweep > 180 ? 1 : 0} 1 ${end.x} ${end.y}`;
}

export const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);
