import { minPrefixDistance, prefixDistances } from './levenshtein';

/** One way a word can sound: `stop` only right before a pause, `start` only at B's start or after a pause. */
export interface AlignForm {
  text: string;
  when: 'always' | 'stop' | 'start';
}

/** One reference word (or opener) the heard buffer may be aligned to, in order. */
export interface AlignNode {
  forms: AlignForm[];
  /** Cost of the word being left out entirely. */
  skipCost: number;
  /** Cost of the buffer beginning at this node (Infinity: not a starting point). */
  entryCost: number;
  /** Highest edit-distance share a span may have to count as this node (Infinity: any). */
  maxRatio: number;
}

export interface AlignInput {
  /** The heard buffer B (collapsed symbols), anchored at the commit point. */
  text: string;
  /** pauses[i]: a pause right before text[i]; pauses[0] before B, pauses[text.length] after it (silence). */
  pauses: readonly boolean[];
  nodes: readonly AlignNode[];
  /** More may still be heard: the last span may be only the beginning of a word. */
  openEnd: boolean;
  /** Cost of a stray run of at most `junkMax` symbols next to a pause. */
  junkCost: number;
  junkMax: number;
}

export type Segment =
  | { kind: 'word'; node: number; from: number; to: number; cost: number; size: number; partial: boolean }
  | { kind: 'skip'; node: number }
  | { kind: 'junk'; from: number; to: number };

export interface Alignment {
  cost: number;
  path: Segment[];
}

/** Cells costing this much more than the best at the same symbol are not expanded. */
const BEAM = 4;

/** How far a span may run past its form's length (a garbled word heard longer). */
const spanSlack = (size: number) => Math.ceil(size / 2) + 2;

type Back =
  | { kind: 'entry' }
  | { kind: 'skip' }
  | { kind: 'junk'; from: number }
  | { kind: 'word'; from: number; cost: number; size: number };

/**
 * Semi-global alignment of B against the node chain: B's start is anchored, its end is free on
 * the reference side (later nodes may go unvisited) and, with `openEnd`, the last word may be
 * half said. Moves: a word's span (any allowed form, edit distance), skipping a word, a stray
 * run beside a pause. Returns the cheapest path, or null when B is empty.
 */
export function align({ text, pauses, nodes, openEnd, junkCost, junkMax }: AlignInput): Alignment | null {
  const n = text.length;
  if (n === 0) return null;
  const K = nodes.length;
  // cost[k][i]: cheapest way to explain text[0:i] with node k next.
  const cost = Array.from({ length: K + 1 }, () => new Array<number>(n + 1).fill(Infinity));
  const back: (Back | null)[][] = Array.from({ length: K + 1 }, () => new Array<Back | null>(n + 1).fill(null));
  const relax = (k: number, i: number, c: number, b: Back) => {
    if (c < cost[k]![i]!) {
      cost[k]![i] = c;
      back[k]![i] = b;
    }
  };
  for (let k = 0; k < K; k++) relax(k, 0, nodes[k]!.entryCost, { kind: 'entry' });

  let best: { cost: number; k: number; from: number; size: number; partialCost: number } | null = null;
  // Column by column (every move ends at the same or a later symbol, a skip at the next node), so a
  // cell is final when visited; cells far worse than their column's best are not expanded.
  for (let i = 0; i <= n; i++) {
    let columnBest = Infinity;
    for (let k = 0; k <= K; k++) columnBest = Math.min(columnBest, cost[k]![i]!);
    for (let k = 0; k <= K; k++) {
      const here = cost[k]![i]!;
      if (here === Infinity || here > columnBest + BEAM) continue;
      // A stray run beside a pause (a split-off last consonant, a click).
      for (let j = i + 1; j <= Math.min(n, i + junkMax); j++) {
        if (pauses[i] && pauses[j]) relax(k, j, here + junkCost, { kind: 'junk', from: i });
      }
      if (k === K) continue;
      const node = nodes[k]!;
      relax(k + 1, i, here + node.skipCost, { kind: 'skip' });
      for (const { text: f, when } of node.forms) {
        if (when === 'start' && !pauses[i]) continue;
        const maxL = Math.min(n - i, f.length + spanSlack(f.length));
        if (maxL < 1) continue;
        const rest = text.slice(i, i + maxL);
        const d = prefixDistances(rest, f, maxL);
        for (let L = 1; L <= maxL; L++) {
          const j = i + L;
          if (when === 'stop' && !pauses[j] && j < n) continue;
          if (d[L]! > node.maxRatio * f.length) continue;
          relax(k + 1, j, here + d[L]!, { kind: 'word', from: i, cost: d[L]!, size: f.length });
        }
        // Half said at the end: the cheapest beginning of the form.
        if (openEnd && n - i <= f.length) {
          const tail = text.slice(i);
          const partialCost = minPrefixDistance(f, tail);
          const total = here + partialCost;
          if (partialCost <= node.maxRatio * f.length && (!best || total < best.cost)) {
            best = { cost: total, k, from: i, size: f.length, partialCost };
          }
        }
      }
    }
  }

  // The end is free on the reference side: any node may be next once B is used up.
  let endK = -1;
  for (let k = 0; k <= K; k++) {
    // A whole word wins a tie with a half-said one.
    if (cost[k]![n]! <= (best?.cost ?? Infinity) && cost[k]![n]! < Infinity && (endK < 0 || cost[k]![n]! < cost[endK]![n]!)) endK = k;
  }
  const path: Segment[] = [];
  let k: number;
  let i: number;
  let total: number;
  if (endK >= 0) {
    [k, i, total] = [endK, n, cost[endK]![n]!];
  } else if (best) {
    path.push({ kind: 'word', node: best.k, from: best.from, to: n, cost: best.partialCost, size: best.size, partial: true });
    [k, i, total] = [best.k, best.from, best.cost];
  } else {
    return null;
  }
  for (let b = back[k]![i]; b && b.kind !== 'entry'; b = back[k]![i]) {
    if (b.kind === 'skip') {
      k--;
      path.push({ kind: 'skip', node: k });
    } else if (b.kind === 'junk') {
      path.push({ kind: 'junk', from: b.from, to: i });
      i = b.from;
    } else {
      k--;
      path.push({ kind: 'word', node: k, from: b.from, to: i, cost: b.cost, size: b.size, partial: false });
      i = b.from;
    }
  }
  return { cost: total, path: path.reverse() };
}
