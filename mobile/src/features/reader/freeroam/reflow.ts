import { drawnToken, type MushafToken } from '../MushafLines';
import { MUSHAF_MEASURE_SIZE, MUSHAF_WORD_GAP_RATIO } from '../mushafLayout';
import { mushafWidth } from '../mushafWidths';

interface ReflowOptions {
  /** Font family the words are drawn in. */
  family: string;
  fontSize: number;
  /** Width of the text column. */
  columnWidth: number;
  tajweed?: boolean;
  /** Advance of one token at MUSHAF_MEASURE_SIZE; defaults to the baked width tables. */
  widthOf?: (token: MushafToken) => number;
}

/** Advance of one token at `fontSize`, from the baked width tables. */
export function tokenAdvance(token: MushafToken, family: string, fontSize: number, tajweed = false): number {
  const drawn = drawnToken(token, tajweed, family);
  return (mushafWidth(drawn.family, drawn.text) * fontSize) / MUSHAF_MEASURE_SIZE;
}

/**
 * Breaks a run of Mushaf tokens into lines that fit `columnWidth` at `fontSize`.
 * Greedy, like a text editor: it only decides where lines end. Tokens are never split, changed
 * or re-ordered, so the Quran text is exactly what came in. An ayah-end marker may start a line.
 */
export function reflowTokens(tokens: readonly MushafToken[], opts: ReflowOptions): MushafToken[][] {
  const { family, fontSize, columnWidth, tajweed = false } = opts;
  const widthOf =
    opts.widthOf ??
    ((token: MushafToken) => {
      const drawn = drawnToken(token, tajweed, family);
      return mushafWidth(drawn.family, drawn.text);
    });
  const scale = fontSize / MUSHAF_MEASURE_SIZE;
  const gap = fontSize * MUSHAF_WORD_GAP_RATIO;

  const lines: MushafToken[][] = [];
  let line: MushafToken[] = [];
  let used = 0;
  for (const token of tokens) {
    const width = widthOf(token) * scale;
    const next = line.length === 0 ? width : used + gap + width;
    if (line.length > 0 && next > columnWidth) {
      lines.push(line);
      line = [token];
      used = width;
    } else {
      line.push(token);
      used = next;
    }
  }
  if (line.length > 0) lines.push(line);
  return lines;
}
