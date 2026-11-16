export interface RiverLayout {
  /** `row` is the label's stagger row (0-2); `length` is the stream path's length in points. */
  streams: { d: string; labelX: number; labelY: number; row: number; length: number }[];
  merge: { x: number; y: number };
  river: string;
  overflow: number;
}

export const RIVER_HEIGHT = 300;
const TOP = 20;
export const LABEL_TOP = 24;
export const LABEL_W = 110;
const MAX_STREAMS = 5;

const r1 = (n: number) => Math.round(n * 10) / 10;

type P = [number, number];
/** A cubic Bezier's length, sampled (32 chords are well inside 0.1 pt for these curves). */
function cubicLength(p0: P, p1: P, p2: P, p3: P): number {
  const at = (t: number, k: 0 | 1) =>
    (1 - t) ** 3 * p0[k] + 3 * (1 - t) ** 2 * t * p1[k] + 3 * (1 - t) * t ** 2 * p2[k] + t ** 3 * p3[k];
  let len = 0;
  let prev: P = p0;
  for (let i = 1; i <= 32; i++) {
    const next: P = [at(i / 32, 0), at(i / 32, 1)];
    len += Math.hypot(next[0] - prev[0], next[1] - prev[1]);
    prev = next;
  }
  return len;
}

export function riverLayout(count: number, width: number): RiverLayout {
  const grouped = count > 6;
  const n = Math.max(0, grouped ? MAX_STREAMS : count);
  const merge = { x: r1(width / 2), y: 250 };

  // Each label sits over its own stream's start x (clamped so the 110pt box
  // stays inside the width) and is staggered into up to 3 rows so boxes never
  // overlap. Widths below ~300pt are out of scope: 6 streams would not fit.
  const half = LABEL_W / 2;
  const startX = (i: number) =>
    n === 1 ? merge.x : r1((width * (i + 0.5)) / n);
  const labelXs = Array.from({ length: n }, (_, i) =>
    Math.min(Math.max(startX(i), half), width - half),
  );
  // Fewest rows (max 3) such that labels sharing a row (i and i + rows) clear
  // each other; measured on the clamped positions, which the edges squeeze.
  let rows = 1;
  while (
    rows < 3 &&
    labelXs.some((x, i) => i + rows < n && labelXs[i + rows] - x < LABEL_W)
  )
    rows++;

  const streams = Array.from({ length: n }, (_, i) => {
    const x = startX(i);
    const d =
      n === 1
        ? `M ${x} ${TOP} L ${merge.x} ${merge.y}`
        : `M ${x} ${TOP} C ${x} 140 ${merge.x} 130 ${merge.x} ${merge.y}`;
    const length =
      n === 1
        ? Math.hypot(merge.x - x, merge.y - TOP)
        : cubicLength([x, TOP], [x, 140], [merge.x, 130], [merge.x, merge.y]);
    return {
      d,
      labelX: labelXs[i],
      labelY: LABEL_TOP + (i % rows) * 50,
      row: i % rows,
      length,
    };
  });

  const endX = r1(width * 0.35);
  const river = `M ${merge.x} ${merge.y} C ${merge.x} 275 ${endX} 275 ${endX} ${RIVER_HEIGHT}`;
  return { streams, merge, river, overflow: grouped ? count - MAX_STREAMS : 0 };
}
