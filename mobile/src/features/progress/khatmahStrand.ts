/** Geometry for the khatmah strand: 30 juz as tasbih beads on a sagging thread, or as one segmented line. */

export const STRAND_WIDTH = 300;
export const BEADS_HEIGHT = 34;
export const LINE_HEIGHT = 10;
const SEGMENTS = 30;

/** Juz 1 sits at the right, as the mushaf reads, so the strand fills from right to left. */
const fromRight = (i: number, step: number, inset: number) => STRAND_WIDTH - inset - (i + 0.5) * step;

/** The thread's quadratic sag: ends at y=8, lowest point y=24 in the middle. */
const sag = (x: number) => {
  const t = x / STRAND_WIDTH;
  return 8 + 16 * 4 * t * (1 - t);
};

export const THREAD_PATH = `M 4 ${sag(4)} Q ${STRAND_WIDTH / 2} ${2 * sag(STRAND_WIDTH / 2) - 8} ${STRAND_WIDTH - 4} ${sag(STRAND_WIDTH - 4)}`;

export interface Bead {
  x: number;
  y: number;
  r: number;
  /** 0..1 read. */
  v: number;
  /** A larger spacer bead closes each ten juz, the way a tasbih marks its thirds. */
  marker: boolean;
}

export function beads(juz: readonly number[]): Bead[] {
  const inset = 10;
  const step = (STRAND_WIDTH - inset * 2) / SEGMENTS;
  return Array.from({ length: SEGMENTS }, (_, i) => {
    const x = fromRight(i, step, inset);
    const marker = i === 9 || i === 19 || i === 29;
    return { x, y: sag(x), r: marker ? 4.6 : 3.7, v: clamp(juz[i] ?? 0), marker };
  });
}

export interface Segment {
  x: number;
  width: number;
  /** x and width of the read part, which grows from the segment's right edge. */
  fillX: number;
  fillWidth: number;
  v: number;
}

export function segments(juz: readonly number[]): Segment[] {
  const gap = 2;
  const width = (STRAND_WIDTH - gap * (SEGMENTS - 1)) / SEGMENTS;
  return Array.from({ length: SEGMENTS }, (_, i) => {
    const x = STRAND_WIDTH - (i + 1) * width - i * gap;
    const v = clamp(juz[i] ?? 0);
    return { x, width, fillX: x + width * (1 - v), fillWidth: width * v, v };
  });
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
