import { align, type AlignForm, type AlignNode, type Segment } from './align';
import {
  AHEAD_CREDIT,
  COLLAPSED_SYMBOLS,
  GARBLE_MAX_RATIO,
  IBTIDA_BACK,
  IBTIDA_COST,
  JUNK_COST,
  JUNK_MAX,
  MATCH_MAX_RATIO,
  PAUSE_MS,
  RETRY_CONFIRM_EVENTS,
  SKIP_COST_RATIO,
  SKIP_LOOKAHEAD,
  STABLE_LAG_MS,
} from './constants';
import { levenshtein, minPrefixDistance } from './levenshtein';
import type { ExpectedWord, Openers, SymbolEvent } from './types';

export type TrackedState = 'pending' | 'said' | 'helped';

export interface TrackerSnapshot {
  /** The word to say next (the passage length once every word is done). */
  cursor: number;
  states: TrackedState[];
  /** The word at `cursor` is amber: a confirmed mistake or skip, waiting to be said right. */
  retry: boolean;
  /** Words that went amber before they were said. */
  slipped: boolean[];
  /** Audio time the last said word ended, for latency. */
  lastSaidEndMs: number | null;
}

export interface Tracker {
  push(e: SymbolEvent): TrackerSnapshot;
  /** Peek: the current word is shown as helped and the cursor moves on. */
  help(): TrackerSnapshot;
  snapshot(): TrackerSnapshot;
}

const collapsible = new Set(COLLAPSED_SYMBOLS);

/** R11: runs of a repeated vowel/madd symbol count as one, so madd length never decides a match. */
export function collapseRuns(form: string): string {
  let out = '';
  for (const s of form) if (!(collapsible.has(s) && out.endsWith(s))) out += s;
  return out;
}

function formsOf(texts: [string | null, AlignForm['when']][]): AlignForm[] {
  const forms: AlignForm[] = [];
  for (const [raw, when] of texts) {
    const text = raw ? collapseRuns(raw) : '';
    if (text && !forms.some((f) => f.text === text && f.when === when)) forms.push({ text, when });
  }
  return forms;
}

const wordForms = (w: ExpectedWord) =>
  formsOf([
    [w.mid, 'always'],
    [w.joined, 'always'],
    [w.stop, 'stop'],
    [w.start, 'start'],
  ]);

/** Nodes after the cursor the alignment may reach (skips beyond SKIP_LOOKAHEAD need two more). */
const WINDOW = SKIP_LOOKAHEAD + 2;
/** Most heard symbols aligned at once; decisions commit from the front long before this. */
const BUFFER_CAP = 120;

/** A heard symbol; a collapsed run keeps its first and last time. */
interface Heard {
  s: string;
  startMs: number;
  endMs: number;
}

type WordSegment = Extract<Segment, { kind: 'word' }>;

/** What a chain node stands for. */
type NodeRef = { kind: 'opener' } | { kind: 'replay'; word: number } | { kind: 'word'; word: number };

export function createTracker(
  words: readonly ExpectedWord[],
  openers: Openers | null,
  opts: { firstIsBasmalah?: boolean } = {},
): Tracker {
  const count = words.length;
  const forms = words.map(wordForms);
  const sizes = forms.map((f) => f[0]!.text.length);
  // At 1:1 the basmalah is the first ayah, so only the isti'adha may come before it.
  const openerForms = (openers ? [openers.istiadha, ...(opts.firstIsBasmalah ? [] : [openers.basmalah])] : [])
    .map((list) => formsOf(list.map((f) => [f, 'always'])))
    .filter((f) => f.length > 0);

  const heard: Heard[] = [];
  let pos = 0;
  let committedTo = -Infinity;

  const states: TrackedState[] = words.map(() => 'pending');
  const slipped = words.map(() => false);
  let cursor = 0;
  let retry = false;
  let lastSaidEndMs: number | null = null;
  /** Words after the cursor already said while the cursor word was skipped: word → end time. */
  const ahead = new Map<number, number>();
  /** A mistake seen but not yet shown: which, and on which push it was last reached. */
  let pending: { key: string; seen: number; push: number } | null = null;
  let pushes = 0;

  const gapBefore = (i: number) => heard[i]!.startMs - heard[i - 1]!.endMs;

  /** Openers (before anything is said) or recent words (a restart), then the words from the cursor. */
  function chain(): { nodes: AlignNode[]; refs: NodeRef[] } {
    const nodes: AlignNode[] = [];
    const refs: NodeRef[] = [];
    const wordNode = (j: number, entryCost: number, maxRatio: number): AlignNode => ({
      forms: forms[j]!,
      skipCost: SKIP_COST_RATIO * sizes[j]!,
      entryCost,
      maxRatio,
    });
    if (cursor === 0 && states[0] === 'pending') {
      for (const f of openerForms) {
        nodes.push({ forms: f, skipCost: 0, entryCost: 0, maxRatio: GARBLE_MAX_RATIO });
        refs.push({ kind: 'opener' });
      }
    } else {
      for (let j = Math.max(0, cursor - IBTIDA_BACK); j < cursor; j++) {
        nodes.push(wordNode(j, IBTIDA_COST, GARBLE_MAX_RATIO));
        refs.push({ kind: 'replay', word: j });
      }
    }
    for (let j = cursor, taken = 0; j < count && taken < WINDOW; j++) {
      if (ahead.has(j)) continue;
      nodes.push(wordNode(j, j === cursor ? 0 : Infinity, Infinity));
      refs.push({ kind: 'word', word: j });
      taken++;
    }
    return { nodes, refs };
  }

  /** Edit distance from a heard span to the nearest of the word's forms. */
  function wholeCost(word: number, span: string): number {
    return Math.min(...forms[word]!.map(({ text: f }) => levenshtein(span, f)));
  }

  /** Close to the beginning of one of its forms: a word still being (or cut off while being) said. */
  function halfSaid(word: number, span: string): boolean {
    return forms[word]!.some(({ text: f }) => minPrefixDistance(f, span) <= MATCH_MAX_RATIO * f.length);
  }

  /** Align the buffer once and act on every decided span, front first. Returns whether B moved. */
  function step(): boolean {
    const n = Math.min(heard.length - pos, BUFFER_CAP);
    if (n <= 0 || cursor >= count) return false;
    const capped = pos + n < heard.length;
    const last = heard[pos + n - 1]!;
    const silent = !capped && committedTo - last.endMs >= PAUSE_MS;
    const pauses = Array.from({ length: n + 1 }, (_, i) =>
      i === 0 ? pos === 0 || gapBefore(pos) >= PAUSE_MS : i === n ? silent : gapBefore(pos + i) >= PAUSE_MS,
    );
    const text = heard.slice(pos, pos + n).map((h) => h.s).join('');
    const { nodes, refs } = chain();
    const result = align({ text, pauses, nodes, openEnd: true, junkCost: JUNK_COST, junkMax: JUNK_MAX });
    if (!result) return false;

    const path = result.path;
    let consumed = 0;
    for (let s = 0; s < path.length; s++) {
      const seg = { ...path[s]! };
      if (seg.kind === 'skip') continue;
      if (seg.kind === 'word' && seg.partial) {
        // Cut off before the silence: said only if it is in fact the whole word, a little garbled.
        if (!silent || refs[seg.node]!.kind !== 'word') break;
        seg.cost = wholeCost((refs[seg.node] as { word: number }).word, text.slice(seg.from, seg.to));
        if (seg.cost > MATCH_MAX_RATIO * seg.size) break;
      }
      // Decided only with right context: a pause after it, half the next word heard, or nothing
      // but strays before the silence.
      const later = path.slice(s + 1).filter((x): x is WordSegment => x.kind === 'word');
      const nextRef = later[0] ? refs[later[0].node]! : undefined;
      const need = nextRef && nextRef.kind !== 'opener' ? Math.max(2, Math.ceil(sizes[nextRef.word]! / 2)) : 2;
      if (!pauses[seg.to] && !(later[0] && n - seg.to >= need) && !silent) break;
      const endMs = heard[pos + seg.to - 1]!.endMs;
      const ref = seg.kind === 'word' ? refs[seg.node]! : null;
      if (!ref || ref.kind !== 'word') {
        consumed = seg.to; // a stray run, an opener or a restart: nothing new to show
        continue;
      }
      const word = seg as WordSegment;
      const ratio = word.cost / word.size;
      // Cut off before the silence: the beginning of the word, not a garbled whole one.
      if (later.length === 0 && ratio > MATCH_MAX_RATIO && halfSaid(ref.word, text.slice(word.from, word.to))) break;
      if (ref.word === cursor && ratio <= GARBLE_MAX_RATIO) {
        said(endMs);
        consumed = seg.to;
        continue;
      }
      // A mistake: the cursor word garbled past recognition, or skipped (a later word said instead).
      if (!retry) {
        const key = `${ref.word === cursor ? 'garbled' : 'skip'}:${cursor}:${pos}:${ref.word}`;
        if (pending?.key !== key) pending = { key, seen: 1, push: pushes };
        else if (pending.push === pushes - 1) pending = { key, seen: pending.seen + 1, push: pushes };
        else if (pending.push !== pushes) pending = { key, seen: 1, push: pushes };
        if (pending.seen < RETRY_CONFIRM_EVENTS) break;
        pending = null;
        retry = true;
      }
      if (ref.word > cursor && ratio <= GARBLE_MAX_RATIO) ahead.set(ref.word, endMs);
      consumed = seg.to;
    }
    pos += consumed;
    return consumed > 0;
  }

  /** The cursor word is said; the words already said ahead of it come along. */
  function said(endMs: number) {
    states[cursor] = 'said';
    slipped[cursor] = retry;
    lastSaidEndMs = endMs;
    cursor++;
    for (let credited = 0; credited < AHEAD_CREDIT && ahead.has(cursor); credited++) {
      states[cursor] = 'said';
      lastSaidEndMs = Math.max(lastSaidEndMs, ahead.get(cursor)!);
      cursor++;
    }
    retry = false;
    ahead.clear();
    pending = null;
  }

  function ingest(e: SymbolEvent) {
    const bound = e.windowEndMs - STABLE_LAG_MS;
    if (bound <= committedTo) return;
    for (const { s, tMs } of e.symbols) {
      if (tMs <= committedTo || tMs > bound) continue;
      const last = heard[heard.length - 1];
      if (last && last.s === s && collapsible.has(s)) last.endMs = tMs;
      else heard.push({ s, startMs: tMs, endMs: tMs });
    }
    committedTo = bound;
  }

  function snapshot(): TrackerSnapshot {
    return { cursor, states: [...states], retry: retry && cursor < count, slipped: [...slipped], lastSaidEndMs };
  }

  return {
    push(e) {
      pushes++;
      ingest(e);
      while (step());
      return snapshot();
    },
    help() {
      // What was heard so far belonged to the attempt the learner gave up on.
      pos = heard.length;
      if (cursor < count) {
        states[cursor] = 'helped';
        cursor++;
      }
      retry = false;
      ahead.clear();
      pending = null;
      return snapshot();
    },
    snapshot,
  };
}
