export interface RiverLayout {
  streams: { d: string; labelX: number; labelY: number }[];
  merge: { x: number; y: number };
  river: string;
  overflow: number;
}

export const RIVER_HEIGHT = 300;
const TOP = 20;
const LABEL_W = 110;
const LABEL_H = 44;
const MAX_STREAMS = 5;

const r1 = (n: number) => Math.round(n * 10) / 10;

export function riverLayout(count: number, width: number): RiverLayout {
  const grouped = count > 6;
  const n = Math.max(0, grouped ? MAX_STREAMS : count);
  const merge = { x: width / 2, y: 250 };

  // Labels are spread across the width and staggered into rows so the
  // 110x44 boxes never overlap, however many streams there are.
  const half = LABEL_W / 2;
  const span = Math.max(width - LABEL_W, 0);
  const step = n > 1 ? span / (n - 1) : 0;
  const rows = n > 1 ? Math.ceil(LABEL_W / step) : 1;

  const streams = Array.from({ length: n }, (_, i) => {
    const x = n === 1 ? merge.x : r1((width * (i + 0.5)) / n);
    const d =
      n === 1
        ? `M ${x} ${TOP} L ${merge.x} ${merge.y}`
        : `M ${x} ${TOP} C ${x} 140 ${merge.x} 130 ${merge.x} ${merge.y}`;
    return {
      d,
      labelX: n === 1 ? merge.x : r1(half + step * i),
      labelY: half / 2 + 2 + (i % rows) * (LABEL_H + 6),
    };
  });

  const river = `M ${merge.x} ${merge.y} C ${merge.x} 275 ${width * 0.35} 275 ${width * 0.35} ${RIVER_HEIGHT}`;
  return { streams, merge, river, overflow: grouped ? count - MAX_STREAMS : 0 };
}
