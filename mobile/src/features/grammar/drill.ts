import type { GrammarCatalog, GrammarItem, GrammarProgress } from '../../api/grammar';

// Pure logic for a Grammar Drill: choosing the questions, shuffling, and a reducer that tracks one
// session. No React, no I/O, and all randomness comes from an injected `random` so tests are exact.

export type DrillScope = { kind: 'topic'; topic: string } | { kind: 'mixed' };
export const DRILL_SIZE = 10;

/** Fisher–Yates; returns a copy. */
export function shuffle<T>(xs: readonly T[], random: () => number): T[] {
  const out = xs.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Unseen items first, then items still in learning that are due (on or before `today`), then
 * learning items not yet due, then mastered items by due date. Each group is shuffled with
 * `random` so drills vary. Mixed = topics where the learner has started any item; empty if none.
 */
export function pickDrillItems(
  catalog: GrammarCatalog,
  progress: GrammarProgress,
  scope: DrillScope,
  today: string,
  random: () => number,
  size = DRILL_SIZE,
): GrammarItem[] {
  let pool: GrammarItem[];
  if (scope.kind === 'topic') {
    pool = catalog.items.filter((item) => item.topic === scope.topic);
  } else {
    const started = new Set<string>();
    for (const id of Object.keys(progress.items)) {
      const item = catalog.byId.get(id);
      if (item) started.add(item.topic);
    }
    pool = catalog.items.filter((item) => started.has(item.topic));
  }

  const unseen: GrammarItem[] = [];
  const due: GrammarItem[] = [];
  const later: GrammarItem[] = [];
  const mastered: GrammarItem[] = [];
  for (const item of pool) {
    const p = progress.items[item.id];
    if (!p) unseen.push(item);
    else if (p.state === 'mastered') mastered.push(item);
    else if (!p.dueOn || p.dueOn <= today) due.push(item);
    else later.push(item);
  }
  const dueOn = (item: GrammarItem) => progress.items[item.id]?.dueOn ?? '';
  // Shuffle first so ties on the same due date come out in a varied order (sort is stable).
  const byDueDate = shuffle(mastered, random).sort((a, b) => (dueOn(a) < dueOn(b) ? -1 : dueOn(a) > dueOn(b) ? 1 : 0));
  return [...shuffle(unseen, random), ...shuffle(due, random), ...shuffle(later, random), ...byDueDate].slice(0, Math.max(0, size));
}

/** Per-question answer state. `answer` = what the learner has chosen so far. */
export type Answer =
  | { kind: 'choice'; picked: number | null } // multiple_choice, choose_ending, find_root, tap_word
  | { kind: 'build'; order: number[]; pool: number[] }; // indices into the shuffled token list

export type QuestionState = {
  item: GrammarItem;
  /** build_sentence only: tokens in display order (shuffled, guaranteed not already correct when they differ). */
  shuffled?: string[];
  answer: Answer;
  attempts: number; // checks made
  firstTryCorrect: boolean | null; // set on the first check only
  usedHint: boolean; // hint opened before the first check
  solved: boolean;
  /** Choice types: options (or words) already picked wrong. They stay dimmed and cannot be picked again. */
  tried: number[];
  /** Wrong REVEAL_AFTER times: the right answer is shown and the learner may move on. Grading is unchanged. */
  revealed: boolean;
};

/** After this many wrong checks on one question the right answer is shown, so nobody gets stuck. */
export const REVEAL_AFTER = 2;

export type DrillState = { questions: QuestionState[]; index: number; finished: boolean };
export type DrillAction =
  | { type: 'pick'; option: number } // choice types: picks + checks at once
  | { type: 'place'; token: number } // build: pool -> order
  | { type: 'unplace'; position: number } // build: order -> pool
  | { type: 'check' } // build: only when pool is empty
  | { type: 'hint' }
  | { type: 'retry' } // clears a wrong answer so the learner can try again
  | { type: 'next' };

const MAX_SHUFFLES = 10;

/** Shuffles tokens so they do not already read in the right order (re-shuffle, then rotate). */
function shuffleTokens(tokens: readonly string[], random: () => number): string[] {
  const right = tokens.join(' ');
  if (tokens.length < 2 || tokens.every((t) => t === tokens[0])) return tokens.slice();
  for (let i = 0; i < MAX_SHUFFLES; i++) {
    const out = shuffle(tokens, random);
    if (out.join(' ') !== right) return out;
  }
  // Rotating by one always differs unless every token is identical, which is handled above.
  return [...tokens.slice(1), tokens[0]];
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

function newQuestion(item: GrammarItem, random: () => number): QuestionState {
  const base = { item, attempts: 0, firstTryCorrect: null, usedHint: false, solved: false, tried: [], revealed: false };
  if (item.type === 'build_sentence') {
    const shuffled = shuffleTokens(item.tokens, random);
    return { ...base, shuffled, answer: { kind: 'build', order: [], pool: range(shuffled.length) } };
  }
  return { ...base, answer: { kind: 'choice', picked: null } };
}

export function initialDrillState(items: GrammarItem[], random: () => number): DrillState {
  return { questions: items.map((item) => newQuestion(item, random)), index: 0, finished: items.length === 0 };
}

function optionCount(item: GrammarItem): number {
  switch (item.type) {
    case 'tap_word': return item.words.length;
    case 'tap_mushaf': return item.wordCount;
    case 'build_sentence': return 0;
    default: return item.options.length;
  }
}

export function isCorrect(q: QuestionState): boolean {
  const { item, answer } = q;
  if (item.type === 'build_sentence') {
    if (answer.kind !== 'build' || !q.shuffled) return false;
    return answer.order.map((i) => q.shuffled?.[i] ?? '').join(' ') === item.tokens.join(' ');
  }
  return answer.kind === 'choice' && answer.picked === item.answer;
}

/** The right answer laid out as this question's answer state (build: the shuffled tokens in order). */
function rightAnswer(q: QuestionState): Answer {
  const { item } = q;
  if (item.type !== 'build_sentence') return { kind: 'choice', picked: item.answer };
  const left = (q.shuffled ?? []).map((token, i) => ({ token, i }));
  const order: number[] = [];
  for (const token of item.tokens) {
    const at = left.findIndex((x) => x.token === token);
    if (at >= 0) order.push(left.splice(at, 1)[0]!.i);
  }
  return { kind: 'build', order, pool: left.map((x) => x.i) };
}

/**
 * Records one check: counts the attempt, grades the first one only, and marks it solved if right.
 * A wrong pick is remembered (so it stays dimmed); the REVEAL_AFTER-th wrong check reveals the answer.
 */
function checked(q: QuestionState): QuestionState {
  const right = isCorrect(q);
  const attempts = q.attempts + 1;
  const base = { ...q, attempts, firstTryCorrect: q.firstTryCorrect ?? right, solved: right };
  if (right) return base;
  const { answer } = q;
  const tried = answer.kind === 'choice' && answer.picked !== null ? [...q.tried, answer.picked] : q.tried;
  if (attempts < REVEAL_AFTER) return { ...base, tried };
  return { ...base, tried, revealed: true, answer: rightAnswer(q) };
}

/** Solved or revealed: the question is over and Next is open. */
export const isDone = (q: QuestionState) => q.solved || q.revealed;

function reduceQuestion(q: QuestionState, a: DrillAction): QuestionState {
  if (isDone(q)) return q;
  const { answer } = q;
  switch (a.type) {
    case 'pick': {
      if (answer.kind !== 'choice' || !Number.isInteger(a.option) || a.option < 0 || a.option >= optionCount(q.item)) return q;
      if (q.tried.includes(a.option)) return q;
      return checked({ ...q, answer: { kind: 'choice', picked: a.option } });
    }
    case 'place': {
      if (answer.kind !== 'build' || !answer.pool.includes(a.token)) return q;
      return { ...q, answer: { kind: 'build', order: [...answer.order, a.token], pool: answer.pool.filter((t) => t !== a.token) } };
    }
    case 'unplace': {
      if (answer.kind !== 'build' || !Number.isInteger(a.position) || a.position < 0 || a.position >= answer.order.length) return q;
      const token = answer.order[a.position];
      return {
        ...q,
        answer: {
          kind: 'build',
          order: answer.order.filter((_, i) => i !== a.position),
          pool: [...answer.pool, token].sort((x, y) => x - y),
        },
      };
    }
    case 'check':
      return answer.kind === 'build' && answer.pool.length === 0 ? checked(q) : q;
    case 'hint':
      return q.firstTryCorrect === null && !q.usedHint ? { ...q, usedHint: true } : q;
    case 'retry': {
      if (q.attempts === 0) return q;
      if (answer.kind === 'choice') return answer.picked === null ? q : { ...q, answer: { kind: 'choice', picked: null } };
      return { ...q, answer: { kind: 'build', order: [], pool: range(q.shuffled?.length ?? 0) } };
    }
    default:
      return q;
  }
}

export function drillReducer(s: DrillState, a: DrillAction): DrillState {
  if (s.finished) return s;
  const current = s.questions[s.index];
  if (!current) return s;
  if (a.type === 'next') {
    if (!isDone(current)) return s;
    return s.index + 1 >= s.questions.length ? { ...s, finished: true } : { ...s, index: s.index + 1 };
  }
  const updated = reduceQuestion(current, a);
  if (updated === current) return s;
  return { ...s, questions: s.questions.map((q, i) => (i === s.index ? updated : q)) };
}

/** `correct` and `byTopic` count first-try-correct answers; `missed` are questions answered wrong first. */
export function drillSummary(s: DrillState): { correct: number; total: number; missed: QuestionState[]; byTopic: Record<string, number> } {
  const byTopic: Record<string, number> = {};
  let correct = 0;
  const missed: QuestionState[] = [];
  for (const q of s.questions) {
    const topic = q.item.topic;
    byTopic[topic] = (byTopic[topic] ?? 0) + (q.firstTryCorrect === true ? 1 : 0);
    if (q.firstTryCorrect === true) correct++;
    else if (q.firstTryCorrect === false) missed.push(q);
  }
  return { correct, total: s.questions.length, missed, byTopic };
}
