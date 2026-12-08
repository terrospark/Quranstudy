import { align, type AlignForm, type AlignNode, type Segment } from './align';
import {
  CORRECT_AFTER_TRIES,
  AHEAD_CREDIT,
  COLLAPSED_SYMBOLS,
  GARBLE_MAX_RATIO,
  IBTIDA_BACK,
  IBTIDA_COST,
  JUNK_COST,
  JUNK_MAX,
  KNOT_MS,
  MATCH_MAX_RATIO,
  NEXT_WORD_CONTEXT,
  PAUSE_MS,
  RETRY_CONFIRM_EVENTS,
  SKIP_COST_RATIO,
  SKIP_LOOKAHEAD,
  STABLE_LAG_MS,
  WORD_END_MS,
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
  /** The learner was silent for KNOT_MS or more (audio time) before saying this word. */
  pausedBefore: boolean[];
  /** Words the reciter said for the learner (after CORRECT_AFTER_TRIES wrong tries), as opposed to a peek. */
  corrected: boolean[];
  /** Audio time the last said word ended, for latency. */
  lastSaidEndMs: number | null;
  /** Wrong tries at the word at `cursor` (0 once it is said or helped). */
  tries: number;
  /** The reciter corrects the word at `cursor`: it is shown, and is counted as helped once said. */
  correcting: boolean;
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

/**
 * Words from the cursor the alignment sees: the cursor, SKIP_LOOKAHEAD words it may skip to, and one
 * more as right context for the last of them. So the DP can in fact skip as far as cursor+4 (each
 * skipped word costing SKIP_COST_RATIO of its length); that only happens when the speech fits nothing nearer.
 */
const WINDOW = SKIP_LOOKAHEAD + 2;
/** Most heard symbols aligned at once; decisions commit from the front long before this. */
const BUFFER_CAP = 120;
/** Heard symbols before the commit point kept before trimming (one stays, for the gap before B). */
const TRIM_AT = 512;
/** Cost per symbol heard after the passage's last word: a stray run's rate (JUNK_COST over JUNK_MAX). */
const TAIL_COST = JUNK_COST / JUNK_MAX;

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
  /** Symbols trimmed off the front of `heard`: `trimmed + pos` is an offset that survives a trim. */
  let trimmed = 0;
  let committedTo = -Infinity;

  const states: TrackedState[] = words.map(() => 'pending');
  const slipped = words.map(() => false);
  const pausedBefore = words.map(() => false);
  const corrected = words.map(() => false);
  let cursor = 0;
  let retry = false;
  let lastSaidEndMs: number | null = null;
  /** Words after the cursor already said while the cursor word was skipped: word → end time. */
  const ahead = new Map<number, number>();
  /** A mistake seen but not yet shown: which, and on which push it was last reached. */
  let pending: { key: string; seen: number; push: number } | null = null;
  let pushes = 0;
  /** Wrong tries at the cursor word, and the audio time the last wrong attempt ended. */
  let tries = 0;
  let lastWrongEndMs = -Infinity;

  const gapBefore = (i: number) => heard[i]!.startMs - heard[i - 1]!.endMs;

  /** Openers (before anything is said) or recent words (a restart), then the words from the cursor. */
  function chain(): { nodes: AlignNode[]; refs: NodeRef[]; reachesEnd: boolean } {
    const nodes: AlignNode[] = [];
    const refs: NodeRef[] = [];
    const wordNode = (j: number, entryCost: number, maxRatio: number): AlignNode => ({
      forms: forms[j]!,
      skipCost: SKIP_COST_RATIO * sizes[j]!,
      entryCost,
      maxRatio,
      prefixRatio: 0,
    });
    // Openers and restarts may also be begun and dropped at a pause, then said again or left out.
    if (cursor === 0 && states[0] === 'pending') {
      for (const f of openerForms) {
        nodes.push({ forms: f, skipCost: 0, entryCost: 0, maxRatio: GARBLE_MAX_RATIO, prefixRatio: MATCH_MAX_RATIO });
        refs.push({ kind: 'opener' });
      }
    } else {
      for (let j = Math.max(0, cursor - IBTIDA_BACK); j < cursor; j++) {
        nodes.push({ ...wordNode(j, IBTIDA_COST, GARBLE_MAX_RATIO), prefixRatio: MATCH_MAX_RATIO });
        refs.push({ kind: 'replay', word: j });
      }
    }
    let j = cursor;
    for (let taken = 0; j < count && taken < WINDOW; j++) {
      if (ahead.has(j)) continue;
      nodes.push(wordNode(j, j === cursor ? 0 : Infinity, Infinity));
      refs.push({ kind: 'word', word: j });
      taken++;
    }
    while (j < count && ahead.has(j)) j++;
    return { nodes, refs, reachesEnd: j >= count };
  }

  /** Edit distance from a heard span to the nearest of the word's forms. */
  function wholeCost(word: number, span: string): number {
    return Math.min(...forms[word]!.map(({ text: f }) => levenshtein(span, f)));
  }

  /** Close to the beginning of one of its forms: a word still being (or cut off while being) said. */
  function halfSaid(word: number, span: string): boolean {
    return forms[word]!.some(({ text: f }) => minPrefixDistance(f, span) <= MATCH_MAX_RATIO * f.length);
  }

  /** A span near enough to the beginning of its node to hold (a word) or to drop quietly (an opener or restart). */
  function closeBeginning(node: AlignNode, ref: NodeRef, span: string): boolean {
    if (ref.kind === 'word') return wholeCost(ref.word, span) <= MATCH_MAX_RATIO * sizes[ref.word]! || halfSaid(ref.word, span);
    return node.forms.some(({ text: f }) => minPrefixDistance(f, span) <= MATCH_MAX_RATIO * span.length);
  }

  /** Align the buffer once and act on every decided span, front first. Returns whether B moved. */
  function step(): boolean {
    if (ahead.has(cursor)) {
      creditAhead();
      return true;
    }
    const n = Math.min(heard.length - pos, BUFFER_CAP);
    if (n <= 0 || cursor >= count) return false;
    const capped = pos + n < heard.length;
    const last = heard[pos + n - 1]!;
    const silent = !capped && committedTo - last.endMs >= PAUSE_MS;
    const pauses = Array.from({ length: n + 1 }, (_, i) =>
      i === 0 ? pos === 0 || gapBefore(pos) >= PAUSE_MS : i === n ? silent : gapBefore(pos + i) >= PAUSE_MS,
    );
    const text = heard.slice(pos, pos + n).map((h) => h.s).join('');
    const { nodes, refs, reachesEnd } = chain();
    const tailCost = reachesEnd ? TAIL_COST : null;
    const run = (openEnd: boolean, m = n) =>
      align({ text: text.slice(0, m), pauses: pauses.slice(0, m + 1), nodes, openEnd, junkCost: JUNK_COST, junkMax: JUNK_MAX, tailCost });
    let result = run(true);
    // A front span that runs into the first pause (cut off there, or glued across it onto what follows)
    // while what came before the pause is only the far-off beginning of its word, opener or restart:
    // that speech is not being said. Decide it up to the pause as whole words (a lone word said ahead is
    // a skip), the same on every push, so confirmation can land. A close beginning is still held.
    const front = result?.path.find((x) => x.kind !== 'skip');
    const p = pauses.findIndex((x, i) => i > 0 && x);
    if (front?.kind === 'word' && p > front.from && (front.to > p || (front.to === p && front.partial))) {
      if (!closeBeginning(nodes[front.node]!, refs[front.node]!, text.slice(front.from, p))) result = run(false, p) ?? result;
    }
    if (!result) {
      // Nothing in reach explains B (speech longer than the window can hold). Rather than grade
      // it, drop it up to its first pause (or all of it once full): no word lights and none goes
      // amber, and the next phrase is aligned afresh. A guess here could only be a false amber.
      const cut = pauses.findIndex((p, i) => i > 0 && p);
      const drop = cut > 0 ? cut : capped ? n : 0;
      pos += drop;
      return drop > 0;
    }

    const path = result.path;
    let consumed = 0;
    for (let s = 0; s < path.length; s++) {
      const seg = { ...path[s]! };
      if (seg.kind === 'skip') continue;
      if (seg.kind === 'word' && seg.partial) {
        // Cut off before the silence: an opener or restart begun and dropped credits nothing; a
        // word is said only if it is in fact the whole word, a little garbled.
        const ref = refs[seg.node]!;
        if (!silent || !closeBeginning(nodes[seg.node]!, ref, text.slice(seg.from, seg.to))) break;
        if (ref.kind !== 'word') {
          consumed = seg.to;
          continue;
        }
        seg.cost = wholeCost(ref.word, text.slice(seg.from, seg.to));
        if (seg.cost > MATCH_MAX_RATIO * seg.size) break;
      }
      if (seg.kind === 'tail') {
        // After the passage's last word: nothing to grade once it is said. If the path left the
        // cursor word out to get here, it was not said: a mistake, once the speech has stopped.
        if (cursor < count) {
          if (!silent && !capped) break;
          if (!retry && !confirmed(`garbled:${cursor}:${trimmed + pos}`)) break;
          wrong(seg.from, seg.to);
        }
        consumed = seg.to;
        continue;
      }
      // Decided only with right context: a pause after it, the next word begun (NEXT_WORD_CONTEXT
      // symbols of it, or of what follows the passage), or nothing but strays before the silence.
      const later = path.slice(s + 1).filter((x) => x.kind === 'word' || x.kind === 'tail');
      const endMs = heard[pos + seg.to - 1]!.endMs;
      // ...or a clean whole word with nothing heard after it for WORD_END_MS (the end of a phrase).
      const ended = seg.kind === 'word' && !later[0] && seg.cost <= MATCH_MAX_RATIO * seg.size && committedTo - endMs >= WORD_END_MS;
      if (!pauses[seg.to] && !(later[0] && n - seg.to >= NEXT_WORD_CONTEXT) && !silent && !ended) break;
      const ref = seg.kind === 'word' ? refs[seg.node]! : null;
      if (!ref || ref.kind !== 'word') {
        consumed = seg.to; // a stray run, an opener or a restart, begun or whole: nothing new to show
        continue;
      }
      const word = seg as WordSegment;
      const ratio = word.cost / word.size;
      // Cut off before the silence: the beginning of the word, not a garbled whole one.
      if (later.length === 0 && ratio > MATCH_MAX_RATIO && halfSaid(ref.word, text.slice(word.from, word.to))) break;
      if (ref.word === cursor && ratio <= GARBLE_MAX_RATIO) {
        said(heard[pos + word.from]!.startMs, endMs);
        consumed = seg.to;
        continue;
      }
      // A mistake: the cursor word garbled past recognition, or skipped (a later word said instead).
      if (!retry && !confirmed(`${ref.word === cursor ? 'garbled' : 'skip'}:${cursor}:${trimmed + pos}:${ref.word}`)) break;
      wrong(word.from, word.to);
      if (ref.word > cursor && ratio <= GARBLE_MAX_RATIO) ahead.set(ref.word, endMs);
      consumed = seg.to;
    }
    pos += consumed;
    return consumed > 0;
  }

  /** A mistake must be reached on RETRY_CONFIRM_EVENTS successive pushes before amber shows. */
  function confirmed(key: string): boolean {
    if (pending?.key !== key) pending = { key, seen: 1, push: pushes };
    else if (pending.push === pushes - 1) pending = { key, seen: pending.seen + 1, push: pushes };
    else if (pending.push !== pushes) pending = { key, seen: 1, push: pushes };
    if (pending.seen < RETRY_CONFIRM_EVENTS) return false;
    pending = null;
    retry = true;
    return true;
  }

  /** A wrong attempt over heard[pos + from, pos + to): a new try unless it carries on from the last one. */
  function wrong(from: number, to: number) {
    if (to <= from) return;
    if (heard[pos + from]!.startMs - lastWrongEndMs >= PAUSE_MS) tries++;
    lastWrongEndMs = heard[pos + to - 1]!.endMs;
  }

  function clearTries() {
    tries = 0;
    lastWrongEndMs = -Infinity;
  }

  /** The cursor word is said; the words already said ahead of it come along. */
  function said(startMs: number, endMs: number) {
    pausedBefore[cursor] = lastSaidEndMs !== null && startMs - lastSaidEndMs >= KNOT_MS;
    corrected[cursor] = tries >= CORRECT_AFTER_TRIES;
    states[cursor] = corrected[cursor] ? 'helped' : 'said';
    clearTries();
    slipped[cursor] = retry;
    lastSaidEndMs = endMs;
    cursor++;
    retry = false;
    pending = null;
    creditAhead();
  }

  /**
   * Up to AHEAD_CREDIT words already said ahead light up. Any further ones stay in `ahead` and are
   * credited on the next step: a word said right never goes amber.
   */
  function creditAhead() {
    for (let credited = 0; credited < AHEAD_CREDIT && ahead.has(cursor); credited++) {
      states[cursor] = 'said';
      lastSaidEndMs = Math.max(lastSaidEndMs ?? 0, ahead.get(cursor)!);
      ahead.delete(cursor);
      cursor++;
      clearTries();
    }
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
    const live = cursor < count;
    return {
      cursor,
      states: [...states],
      retry: retry && live,
      slipped: [...slipped],
      pausedBefore: [...pausedBefore],
      corrected: [...corrected],
      lastSaidEndMs,
      tries: live ? tries : 0,
      correcting: live && tries >= CORRECT_AFTER_TRIES,
    };
  }

  return {
    push(e) {
      pushes++;
      ingest(e);
      while (step());
      if (cursor >= count) pos = heard.length; // the passage is done: what follows is not graded
      if (pos > TRIM_AT) {
        heard.splice(0, pos - 1);
        trimmed += pos - 1;
        pos = 1;
      }
      return snapshot();
    },
    help() {
      // What was heard so far belonged to the attempt the learner gave up on.
      pos = heard.length;
      if (cursor < count) {
        // Peeked while the reciter was correcting it: it was still said for them.
        corrected[cursor] = tries >= CORRECT_AFTER_TRIES;
        states[cursor] = 'helped';
        cursor++;
      }
      retry = false;
      ahead.clear();
      pending = null;
      clearTries();
      return snapshot();
    },
    snapshot,
  };
}
