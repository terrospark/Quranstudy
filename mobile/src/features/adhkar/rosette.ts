/** A full ring of petals; a longer count is told on it in proportion, as on a misbaha of 33. */
export const MAX_PETALS = 33;
const MIN_PETALS = 12;

/**
 * How `done` of `total` reads as gilded petals. A short part repeats its count round the ring (four
 * adhkar are twelve petals, three each); a long one is told in proportion. A started part always shows
 * gold and an unfinished one never looks complete.
 */
export function petals(total: number, done: number): { count: number; gilt: number } {
  const n = Math.max(0, Math.floor(total));
  if (n === 0) return { count: MIN_PETALS, gilt: 0 };
  const count = n < MIN_PETALS ? n * Math.ceil(MIN_PETALS / n) : Math.min(n, MAX_PETALS);
  const d = Math.min(Math.max(0, Math.floor(done)), n);
  if (d === 0 || d === n) return { count, gilt: d === 0 ? 0 : count };
  return { count, gilt: Math.min(count - 1, Math.max(1, Math.floor((d * count) / n))) };
}

const f = (n: number) => Number(n.toFixed(2));
type Point = [number, number];
const polar = (c: number, r: number, deg: number): Point => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [c + r * Math.cos(a), c + r * Math.sin(a)];
};
const p = (...points: Point[]) => points.map(([x, y]) => `${f(x)} ${f(y)}`).join(' ');

export interface RosettePaths {
  /** Gilded facets in four tones, from shadow to where the light strikes. */
  gilt: [string, string, string, string];
  /** Petals still to be gilded, as outlines. */
  plain: string;
  tips: string;
  plainTips: string;
  /** Radius of the disc in the middle. */
  disc: number;
}

/** The medallion's drawing: each petal two facets, lit from the upper left whichever way it is mirrored. */
export function rosettePaths(size: number, count: number, gilt: number, petal = 11.5, rtl = false): RosettePaths {
  const c = size / 2;
  const k = size / 80;
  const outer = c - 5.5 * k;
  const inner = outer - petal * k;
  const len = outer - inner;
  const half = (180 / count) * 0.9;
  const tones: [string, string, string, string] = ['', '', '', ''];
  let plain = '';
  let tips = '';
  let plainTips = '';
  for (let i = 0; i < count; i += 1) {
    const a = (rtl ? -1 : 1) * (((i + 0.5) * 360) / count);
    const side = (s: number): [Point, Point, Point, Point] => [
      polar(c, inner, a + s * half),
      polar(c, inner + len * 0.62, a + s * half * 1.02),
      polar(c, outer - len * 0.1, a + s * half * 0.42),
      polar(c, outer, a),
    ];
    const on = i < gilt;
    if (on) {
      for (const s of [-1, 1]) {
        const [b0, b1, b2, b3] = side(s);
        const lit = Math.cos(((a + s * 90 - 315) * Math.PI) / 180);
        const tone = Math.min(3, Math.max(0, Math.round((lit + 1) * 1.5)));
        tones[tone] += `M${p(polar(c, inner, a))}L${p(b0)}C${p(b1, b2, b3)}Z`;
      }
    } else {
      const l = side(-1);
      const r = side(1);
      plain += `M${p(l[0])}C${p(l[1], l[2], l[3])}C${p(r[2], r[1], r[0])}`;
    }
    // A small lozenge at every fifth petal, so a long count can be read at a glance.
    const fifth = count >= 10 && (i + 1) % 5 === 0;
    const [x, y] = polar(c, outer + (fifth ? 3.1 : 2.3) * k, a);
    const r = (fifth ? 1.6 : 0.62) * k;
    const mark = fifth
      ? `M${f(x - r)} ${f(y)}L${f(x)} ${f(y - r)}L${f(x + r)} ${f(y)}L${f(x)} ${f(y + r)}Z`
      : `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
    if (on) tips += mark;
    else plainTips += mark;
  }
  return { gilt: tones, plain, tips, plainTips, disc: inner - 2.2 * k };
}
