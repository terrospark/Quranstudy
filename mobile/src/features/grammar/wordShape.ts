import type { Sign } from './content/notice';
import outlines from './content/outlines.json';
import { signsOf } from './signs';

/** One glyph of a word: which outline, and where its origin sits. Font units, y down, baseline 0. */
type Placed = [glyph: number, x: number, y: number];
interface Outline {
  w: number;
  g: Placed[];
  /** Where in `g` the ending's mark is, the ة, and the letters of al-. */
  e?: number;
  t?: number;
  a?: number[];
}

const WORDS = outlines.words as unknown as Readonly<Record<string, Outline>>;
const GLYPHS = outlines.glyphs as unknown as readonly [d: string, left: number, top: number, right: number, bottom: number][];
export const EM = outlines.em;

/** The part of the line every word is drawn in, so cards side by side share one baseline. */
export const ABOVE = Math.round(1.36 * EM);
export const BELOW = Math.round(0.82 * EM);

export type Vowel = 'u' | 'i' | 'a';
interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface WordShape {
  box: Box;
  glyphs: { d: string; x: number; y: number; /** The ending's mark is drawn larger, so it can be read on its bead. */ scale: number; /** The ending's mark, drawn in the colour of its bead. */ mark: Vowel | null }[];
  /** The beads: one, or two joined for the doubled ending. */
  seats: { vowel: Vowel; d: string; box: Box }[];
  /** The bar under al-. */
  bar: Box | null;
  /** The dots under the feminine ending. */
  dots: { x: number; y: number; r: number }[];
}

const around = (boxes: readonly Box[]): Box => ({
  left: Math.min(...boxes.map((b) => b.left)),
  top: Math.min(...boxes.map((b) => b.top)),
  right: Math.max(...boxes.map((b) => b.right)),
  bottom: Math.max(...boxes.map((b) => b.bottom)),
});

const boxOf = ([glyph, x, y]: Placed): Box => {
  const [, left, top, right, bottom] = GLYPHS[glyph];
  return { left: x + left, top: y + top, right: x + right, bottom: y + bottom };
};

const n = Math.round;

/** The bead behind a mark: round for -u, a drop that hangs from the letter for -i, a slanted leaf for -a. */
function seat(vowel: Vowel, x: number, y: number, r: number): { vowel: Vowel; d: string; box: Box } {
  if (vowel === 'u') {
    const d = `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0z`;
    return { vowel, d, box: { left: x - r, top: y - r, right: x + r, bottom: y + r } };
  }
  if (vowel === 'i') {
    const tip = 1.42 * r;
    const d = `M${n(x)} ${n(y - tip)}Q${n(x + r * 0.34)} ${n(y - r)} ${n(x + r * 0.72)} ${n(y - r * 0.69)}A${n(r)} ${n(r)} 0 1 1 ${n(x - r * 0.72)} ${n(y - r * 0.69)}Q${n(x - r * 0.34)} ${n(y - r)} ${n(x)} ${n(y - tip)}z`;
    return { vowel, d, box: { left: x - r, top: y - tip, right: x + r, bottom: y + r } };
  }
  // The leaf points up to the right, as the mark itself slants.
  const [px, py] = [r * 1.2, r * 0.72];
  const d = `M${n(x - px)} ${n(y + py)}Q${n(x - r * 0.95)} ${n(y - r * 0.95)} ${n(x + px)} ${n(y - py)}Q${n(x + r * 0.95)} ${n(y + r * 0.95)} ${n(x - px)} ${n(y + py)}z`;
  return { vowel, d, box: { left: x - px, top: y - py, right: x + px, bottom: y + py } };
}

/** How much larger the ending's mark stands on its bead, and the longest it may become: a mark already joined to a shaddah is long. */
const GROW = 1.45;
const LONGEST = 0.42 * EM;

function build(o: Outline, signs: readonly Sign[]): Omit<WordShape, 'box'> {
  const vowel = (['u', 'i', 'a'] as const).find((v) => signs.includes(v)) ?? null;
  const at = vowel === null || o.e === undefined ? null : boxOf(o.g[o.e]);
  const seats: WordShape['seats'] = [];
  let scale = 1;
  let grown: { x: number; y: number } | null = null;
  if (at && vowel) {
    // Where the font joins the mark to a shaddah they are one glyph, and the bead holds the whole of it.
    const [wide, tall] = [at.right - at.left, at.bottom - at.top];
    scale = Math.max(1, Math.min(GROW, LONGEST / Math.max(wide, tall)));
    const r = (Math.max(wide, tall * 0.92) / 2) * scale + 0.055 * EM;
    // It grows away from the letters: up for a mark above them, down for one below.
    const lift = ((scale - 1) * tall) / 2 + 0.02 * EM;
    const [x, y] = [(at.left + at.right) / 2, (at.top + at.bottom) / 2 + (vowel === 'i' ? lift : -lift)];
    // Two beads, one to each side of the doubled mark, so neither edge crosses it.
    if (signs.includes('n')) seats.push(seat(vowel, x - r * 0.36, y, r), seat(vowel, x + r * 0.36, y, r));
    else seats.push(seat(vowel, x, y, r));
    const [, left, top, right, bottom] = GLYPHS[o.g[o.e!][0]];
    grown = { x: x - (scale * (left + right)) / 2, y: y - (scale * (top + bottom)) / 2 };
  }
  const al = signs.includes('al') && o.a ? around(o.a.map((i) => boxOf(o.g[i]))) : null;
  const bar = al && { left: al.left, right: al.right, top: 0.14 * EM, bottom: 0.21 * EM };
  const taa = signs.includes('taa') && o.t !== undefined ? boxOf(o.g[o.t]) : null;
  const r = 0.055 * EM;
  // Under the letter, and under the bead of -i where there is one.
  const low = taa && Math.max(taa.bottom, ...(vowel === 'i' ? seats.map((s) => s.box.bottom) : [0])) + 0.13 * EM;
  const dots = taa && low !== null ? [-1, 1].map((side) => ({ x: (taa.left + taa.right) / 2 + side * r * 1.5, y: low, r })) : [];
  return { glyphs: o.g.map(([glyph, x, y], i) => (i === o.e && grown ? { d: GLYPHS[glyph][0], ...grown, scale, mark: vowel } : { d: GLYPHS[glyph][0], x, y, scale: 1, mark: null })), seats, bar, dots };
}

/** True when tools/words/bake.py has drawn this text. */
export const hasShape = (text: string): boolean => Object.hasOwn(WORDS, text.normalize('NFC').trim());

/**
 * A taught word as shapes, or null for a text with no outline. The box has room for every sign the
 * word could carry, so a word does not move or change size when its signs come and go.
 */
export function wordShape(text: string, signs: readonly Sign[]): WordShape | null {
  if (!hasShape(text)) return null;
  const o = WORDS[text.normalize('NFC').trim()];
  const full = build(o, signsOf(text));
  const wide = around([{ left: 0, right: o.w, top: 0, bottom: 0 }, ...o.g.map(boxOf), ...full.seats.map((s) => s.box), ...full.dots.map((d) => ({ left: d.x - d.r, right: d.x + d.r, top: d.y - d.r, bottom: d.y + d.r }))]);
  const pad = 0.03 * EM;
  return { ...build(o, signs), box: { left: wide.left - pad, right: wide.right + pad, top: Math.min(-ABOVE, wide.top), bottom: Math.max(BELOW, wide.bottom) } };
}
