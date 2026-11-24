import type { GrammarCatalog, GrammarItem, GrammarProgress } from '../../../api/grammar';
import {
  DRILL_SIZE,
  drillReducer,
  drillSummary,
  initialDrillState,
  isCorrect,
  isDone,
  pickDrillItems,
  REVEAL_AFTER,
  shuffle,
  type DrillState,
} from '../drill';

const src = { kind: 'invented' } as const;
const mc = (id: string, topic: string, answer = 1): GrammarItem => ({
  id, topic, type: 'multiple_choice', prompt: 'p', explanation: 'e', source: src, options: ['a', 'b', 'c'], answer,
});
const tap = (id: string, topic: string): GrammarItem => ({
  id, topic, type: 'tap_word', prompt: 'p', explanation: 'e', source: src, words: ['x', 'y', 'z'], answer: 2,
});
const build = (id: string, topic: string, tokens = ['a', 'b', 'c', 'd']): GrammarItem => ({
  id, topic, type: 'build_sentence', prompt: 'p', explanation: 'e', source: src, english: 'en', tokens,
});

/** Small deterministic generator so tests are reproducible. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}
const fixed = (v: number) => () => v;

function catalogOf(items: GrammarItem[]): GrammarCatalog {
  return { version: 1, topics: [], items, byId: new Map(items.map((i) => [i.id, i])) };
}
const progressOf = (items: GrammarProgress['items'] = {}): GrammarProgress => ({ topics: {}, items });
const ids = (xs: GrammarItem[]) => xs.map((x) => x.id);

describe('shuffle', () => {
  it('returns a permutation copy and leaves the input alone', () => {
    const input = [1, 2, 3, 4, 5, 6];
    const out = shuffle(input, seeded(7));
    expect(out).not.toBe(input);
    expect([...out].sort()).toEqual(input);
    expect(input).toEqual([1, 2, 3, 4, 5, 6]);
  });
  it('is deterministic for the same random source', () => {
    expect(shuffle([1, 2, 3, 4, 5], seeded(3))).toEqual(shuffle([1, 2, 3, 4, 5], seeded(3)));
  });
});

describe('pickDrillItems', () => {
  const items = [
    mc('t1.unseen1', 't1'), mc('t1.unseen2', 't1'),
    mc('t1.learnDue', 't1'), mc('t1.learnLater', 't1'),
    mc('t1.masterOld', 't1'), mc('t1.masterNew', 't1'),
    mc('t2.unseen', 't2'),
  ];
  const catalog = catalogOf(items);
  const progress = progressOf({
    't1.learnDue': { state: 'learning', dueOn: '2026-11-20' },
    't1.learnLater': { state: 'learning', dueOn: '2026-12-01' },
    't1.masterOld': { state: 'mastered', dueOn: '2026-11-30' },
    't1.masterNew': { state: 'mastered', dueOn: '2027-01-15' },
  });

  it('orders unseen, then learning due, then learning not due, then mastered by due date', () => {
    const out = pickDrillItems(catalog, progress, { kind: 'topic', topic: 't1' }, '2026-11-24', seeded(1));
    const got = ids(out);
    expect(got.slice(0, 2).sort()).toEqual(['t1.unseen1', 't1.unseen2']);
    expect(got.slice(2)).toEqual(['t1.learnDue', 't1.learnLater', 't1.masterOld', 't1.masterNew']);
  });

  it('counts an item due today as due', () => {
    const p = progressOf({
      a: { state: 'learning', dueOn: '2026-12-01' },
      b: { state: 'learning', dueOn: '2026-11-24' },
    });
    const c = catalogOf([mc('a', 't'), mc('b', 't')]);
    expect(ids(pickDrillItems(c, p, { kind: 'topic', topic: 't' }, '2026-11-24', fixed(0)))).toEqual(['b', 'a']);
  });

  it('treats a learning item with no due date as due', () => {
    const p = progressOf({
      a: { state: 'learning', dueOn: '2026-12-01' },
      b: { state: 'learning', dueOn: '' },
    });
    const c = catalogOf([mc('a', 't'), mc('b', 't')]);
    expect(ids(pickDrillItems(c, p, { kind: 'topic', topic: 't' }, '2026-11-24', fixed(0)))).toEqual(['b', 'a']);
  });

  it('never returns more than size and defaults to DRILL_SIZE', () => {
    const many = Array.from({ length: 25 }, (_, i) => mc(`m${i}`, 't'));
    const c = catalogOf(many);
    expect(pickDrillItems(c, progressOf(), { kind: 'topic', topic: 't' }, '2026-11-24', seeded(2))).toHaveLength(DRILL_SIZE);
    expect(pickDrillItems(c, progressOf(), { kind: 'topic', topic: 't' }, '2026-11-24', seeded(2), 3)).toHaveLength(3);
  });

  it('returns fewer when the topic has fewer items, with no duplicates', () => {
    const out = pickDrillItems(catalog, progress, { kind: 'topic', topic: 't1' }, '2026-11-24', seeded(5), 50);
    expect(out).toHaveLength(6);
    expect(new Set(ids(out)).size).toBe(6);
  });

  it('topic scope stays in the topic and unknown topics give an empty list', () => {
    const out = pickDrillItems(catalog, progress, { kind: 'topic', topic: 't2' }, '2026-11-24', seeded(1));
    expect(ids(out)).toEqual(['t2.unseen']);
    expect(pickDrillItems(catalog, progress, { kind: 'topic', topic: 'nope' }, '2026-11-24', seeded(1))).toEqual([]);
  });

  it('mixed draws only from topics with any progress', () => {
    const out = pickDrillItems(catalog, progress, { kind: 'mixed' }, '2026-11-24', seeded(1));
    expect(out.length).toBe(6);
    expect(out.every((i) => i.topic === 't1')).toBe(true);
  });

  it('mixed with no started topics is empty', () => {
    expect(pickDrillItems(catalog, progressOf(), { kind: 'mixed' }, '2026-11-24', seeded(1))).toEqual([]);
  });

  it('mixed ignores progress for items the catalog no longer has', () => {
    const p = progressOf({ ghost: { state: 'learning', dueOn: '2026-11-01' } });
    expect(pickDrillItems(catalog, p, { kind: 'mixed' }, '2026-11-24', seeded(1))).toEqual([]);
  });

  it('works when a topic is missing from the catalog topics and progress topics', () => {
    // catalog.topics is empty here on purpose
    expect(pickDrillItems(catalog, progress, { kind: 'topic', topic: 't2' }, '2026-11-24', seeded(1))).toHaveLength(1);
  });

  it('varies within a group with the random source but keeps group order', () => {
    const many = Array.from({ length: 12 }, (_, i) => mc(`u${i}`, 't'));
    const c = catalogOf(many);
    const a = ids(pickDrillItems(c, progressOf(), { kind: 'topic', topic: 't' }, '2026-11-24', seeded(1)));
    const b = ids(pickDrillItems(c, progressOf(), { kind: 'topic', topic: 't' }, '2026-11-24', seeded(99)));
    expect(a).not.toEqual(b);
    expect(a).toEqual(ids(pickDrillItems(c, progressOf(), { kind: 'topic', topic: 't' }, '2026-11-24', seeded(1))));
  });
});

describe('initialDrillState', () => {
  it('starts on the first question with fresh state', () => {
    const s = initialDrillState([mc('a', 't'), build('b', 't')], seeded(1));
    expect(s.index).toBe(0);
    expect(s.finished).toBe(false);
    expect(s.questions).toHaveLength(2);
    expect(s.questions[0]).toMatchObject({
      attempts: 0, firstTryCorrect: null, usedHint: false, solved: false, answer: { kind: 'choice', picked: null },
    });
    expect(s.questions[0].shuffled).toBeUndefined();
    const b = s.questions[1];
    expect(b.answer).toEqual({ kind: 'build', order: [], pool: [0, 1, 2, 3] });
    expect([...(b.shuffled ?? [])].sort()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('an empty drill is finished straight away', () => {
    expect(initialDrillState([], seeded(1)).finished).toBe(true);
  });

  it('build shuffle never equals the correct order, for many seeds', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const q = initialDrillState([build('b', 't', ['a', 'b'])], seeded(seed)).questions[0];
      expect(q.shuffled).toEqual(['b', 'a']);
      const q3 = initialDrillState([build('b', 't', ['a', 'b', 'c'])], seeded(seed)).questions[0];
      expect(q3.shuffled?.join(' ')).not.toBe('a b c');
    }
  });

  it('falls back to a rotation when the random source always reproduces the right order', () => {
    // random()=0.999.. makes Fisher-Yates keep the order (j === i), so every try is "correct".
    const q = initialDrillState([build('b', 't', ['a', 'b', 'c'])], fixed(0.9999)).questions[0];
    expect(q.shuffled).toEqual(['b', 'c', 'a']);
  });

  it('leaves identical tokens alone', () => {
    const q = initialDrillState([build('b', 't', ['a', 'a'])], seeded(1)).questions[0];
    expect(q.shuffled).toEqual(['a', 'a']);
  });
});

function start(items: GrammarItem[], seed = 1): DrillState {
  return initialDrillState(items, seeded(seed));
}
const run = (s: DrillState, ...actions: Parameters<typeof drillReducer>[1][]) => actions.reduce(drillReducer, s);

describe('choice questions', () => {
  it('a right first pick solves it and grades first try', () => {
    const s = run(start([mc('a', 't', 1)]), { type: 'pick', option: 1 });
    expect(s.questions[0]).toMatchObject({ solved: true, firstTryCorrect: true, attempts: 1 });
    expect(isCorrect(s.questions[0])).toBe(true);
  });

  it('a wrong pick leaves it unsolved; retry clears; a later right pick solves without changing firstTryCorrect', () => {
    let s = run(start([mc('a', 't', 1)]), { type: 'pick', option: 0 });
    expect(s.questions[0]).toMatchObject({ solved: false, firstTryCorrect: false, attempts: 1 });
    expect(s.questions[0].answer).toEqual({ kind: 'choice', picked: 0 });
    expect(isCorrect(s.questions[0])).toBe(false);
    s = run(s, { type: 'retry' });
    expect(s.questions[0].answer).toEqual({ kind: 'choice', picked: null });
    expect(s.questions[0].attempts).toBe(1);
    s = run(s, { type: 'pick', option: 1 });
    expect(s.questions[0]).toMatchObject({ solved: true, firstTryCorrect: false, attempts: 2 });
  });

  it('pick after solved is ignored', () => {
    const solved = run(start([mc('a', 't', 1)]), { type: 'pick', option: 1 });
    const after = run(solved, { type: 'pick', option: 0 });
    expect(after).toEqual(solved);
  });

  it('ignores an out-of-range option', () => {
    const s = start([mc('a', 't', 1)]);
    expect(run(s, { type: 'pick', option: 7 })).toEqual(s);
    expect(run(s, { type: 'pick', option: -1 })).toEqual(s);
  });

  it('tap_word: the picked word index is graded against answer', () => {
    let s = run(start([tap('w', 't')]), { type: 'pick', option: 0 });
    expect(s.questions[0]).toMatchObject({ solved: false, firstTryCorrect: false });
    s = run(s, { type: 'retry' }, { type: 'pick', option: 2 });
    expect(s.questions[0]).toMatchObject({ solved: true, firstTryCorrect: false });
  });

  it('retry does nothing when nothing is picked, or once solved', () => {
    const fresh = start([mc('a', 't', 1)]);
    expect(run(fresh, { type: 'retry' })).toEqual(fresh);
    const solved = run(fresh, { type: 'pick', option: 1 });
    expect(run(solved, { type: 'retry' })).toEqual(solved);
  });

  it('choice actions for build (place/check) are ignored', () => {
    const s = start([mc('a', 't', 1)]);
    expect(run(s, { type: 'place', token: 0 }, { type: 'check' }, { type: 'unplace', position: 0 })).toEqual(s);
  });
});

describe('tried options and the reveal', () => {
  it('a wrong pick stays tried after retry and cannot be picked again', () => {
    let s = run(start([mc('a', 't', 2)]), { type: 'pick', option: 0 }, { type: 'retry' });
    expect(s.questions[0].tried).toEqual([0]);
    const again = run(s, { type: 'pick', option: 0 });
    expect(again).toEqual(s);
    s = run(s, { type: 'pick', option: 2 });
    expect(s.questions[0]).toMatchObject({ solved: true, tried: [0], revealed: false });
  });

  it(`reveals the right answer after ${REVEAL_AFTER} wrong checks; grading is unchanged and Next opens`, () => {
    expect(REVEAL_AFTER).toBe(2);
    let s = run(start([mc('a', 't', 2), mc('b', 't', 1)]), { type: 'pick', option: 0 }, { type: 'retry' });
    expect(isDone(s.questions[0])).toBe(false);
    expect(run(s, { type: 'next' })).toEqual(s);
    s = run(s, { type: 'pick', option: 1 });
    expect(s.questions[0]).toMatchObject({
      solved: false, revealed: true, firstTryCorrect: false, attempts: 2, tried: [0, 1],
      answer: { kind: 'choice', picked: 2 },
    });
    expect(isDone(s.questions[0])).toBe(true);
    // Over: no more picks, retries or hints.
    expect(run(s, { type: 'retry' }, { type: 'pick', option: 2 }, { type: 'hint' })).toEqual(s);
    s = run(s, { type: 'next' });
    expect(s.index).toBe(1);
    expect(drillSummary(s).missed.map((q) => q.item.id)).toEqual(['a']);
  });

  it('tap_word reveals too', () => {
    const s = run(start([tap('w', 't')]), { type: 'pick', option: 0 }, { type: 'retry' }, { type: 'pick', option: 1 });
    expect(s.questions[0]).toMatchObject({ revealed: true, tried: [0, 1], answer: { kind: 'choice', picked: 2 } });
  });

  it('build_sentence reveals the tokens in the right order, duplicates included', () => {
    let s = start([build('b', 't', ['x', 'y', 'x', 'z'])], 3);
    const shuffled = s.questions[0].shuffled ?? [];
    const wrong = () => {
      const pool = (s.questions[0].answer as { pool: number[] }).pool;
      s = run(s, ...pool.map((token) => ({ type: 'place' as const, token })), { type: 'check' });
    };
    // The shuffle never starts in the right order, so placing the pool as-is is wrong.
    wrong();
    expect(s.questions[0]).toMatchObject({ revealed: false, tried: [] });
    s = run(s, { type: 'retry' });
    wrong();
    const q = s.questions[0];
    expect(q.revealed).toBe(true);
    expect(q.solved).toBe(false);
    const a = q.answer as { order: number[]; pool: number[] };
    expect(a.pool).toEqual([]);
    expect(a.order.map((i) => shuffled[i])).toEqual(['x', 'y', 'x', 'z']);
  });
});

describe('hint', () => {
  it('sets usedHint before the first check', () => {
    const s = run(start([mc('a', 't', 1)]), { type: 'hint' });
    expect(s.questions[0].usedHint).toBe(true);
  });
  it('does not change grading after the first check', () => {
    const s = run(start([mc('a', 't', 1)]), { type: 'pick', option: 0 }, { type: 'hint' });
    expect(s.questions[0].usedHint).toBe(false);
    const t = run(start([mc('a', 't', 1)]), { type: 'pick', option: 1 }, { type: 'hint' });
    expect(t.questions[0].usedHint).toBe(false);
  });
});

describe('build_sentence', () => {
  /** Shuffled tokens of the question; finds the token index holding each word. */
  const idx = (s: DrillState, word: string) => (s.questions[s.index].shuffled ?? []).indexOf(word);

  it('place moves indices from pool to order and unplace returns them in pool position order', () => {
    let s = start([build('b', 't')]);
    const pool0 = (s.questions[0].answer as { pool: number[] }).pool;
    expect(pool0).toEqual([0, 1, 2, 3]);
    s = run(s, { type: 'place', token: 2 }, { type: 'place', token: 0 }, { type: 'place', token: 3 });
    expect(s.questions[0].answer).toEqual({ kind: 'build', order: [2, 0, 3], pool: [1] });
    s = run(s, { type: 'unplace', position: 0 }); // returns token 2
    expect(s.questions[0].answer).toEqual({ kind: 'build', order: [0, 3], pool: [1, 2] });
    s = run(s, { type: 'unplace', position: 1 }); // returns token 3
    expect(s.questions[0].answer).toEqual({ kind: 'build', order: [0], pool: [1, 2, 3] });
  });

  it('ignores placing a token that is not in the pool, and unplacing a bad position', () => {
    let s = run(start([build('b', 't')]), { type: 'place', token: 1 });
    const before = s;
    s = run(s, { type: 'place', token: 1 }, { type: 'place', token: 9 }, { type: 'unplace', position: 5 }, { type: 'unplace', position: -1 });
    expect(s).toEqual(before);
  });

  it('check is ignored while the pool is not empty', () => {
    const s = run(start([build('b', 't')]), { type: 'place', token: 0 }, { type: 'check' });
    expect(s.questions[0]).toMatchObject({ attempts: 0, firstTryCorrect: null, solved: false });
  });

  function placeWords(s: DrillState, words: string[]) {
    let cur = s;
    for (const w of words) cur = run(cur, { type: 'place', token: idx(cur, w) });
    return cur;
  }

  it('a correct order checks as solved and first-try correct', () => {
    let s = placeWords(start([build('b', 't')]), ['a', 'b', 'c', 'd']);
    s = run(s, { type: 'check' });
    expect(s.questions[0]).toMatchObject({ solved: true, firstTryCorrect: true, attempts: 1 });
    expect(isCorrect(s.questions[0])).toBe(true);
  });

  it('a wrong order leaves it unsolved; retry moves everything back to the pool; fixing it keeps firstTryCorrect false', () => {
    let s = placeWords(start([build('b', 't')]), ['b', 'a', 'c', 'd']);
    s = run(s, { type: 'check' });
    expect(s.questions[0]).toMatchObject({ solved: false, firstTryCorrect: false, attempts: 1 });
    expect(isCorrect(s.questions[0])).toBe(false);
    s = run(s, { type: 'retry' });
    expect(s.questions[0].answer).toEqual({ kind: 'build', order: [], pool: [0, 1, 2, 3] });
    s = run(placeWords(s, ['a', 'b', 'c', 'd']), { type: 'check' });
    expect(s.questions[0]).toMatchObject({ solved: true, firstTryCorrect: false, attempts: 2 });
  });

  it('retry before any check does nothing', () => {
    const s = run(start([build('b', 't')]), { type: 'place', token: 0 });
    expect(run(s, { type: 'retry' })).toEqual(s);
  });

  it('identical tokens in any order count as right', () => {
    let s = start([build('b', 't', ['a', 'b', 'a'])]);
    const shuffled = s.questions[0].shuffled ?? [];
    const aIdx = shuffled.map((w, i) => (w === 'a' ? i : -1)).filter((i) => i >= 0);
    const bIdx = shuffled.indexOf('b');
    s = run(s, { type: 'place', token: aIdx[1] }, { type: 'place', token: bIdx }, { type: 'place', token: aIdx[0] }, { type: 'check' });
    expect(s.questions[0].solved).toBe(true);
  });

  it('pick is ignored on a build question', () => {
    const s = start([build('b', 't')]);
    expect(run(s, { type: 'pick', option: 0 })).toEqual(s);
  });

  it('place after solved is ignored', () => {
    const solved = run(placeWords(start([build('b', 't')]), ['a', 'b', 'c', 'd']), { type: 'check' });
    expect(run(solved, { type: 'unplace', position: 0 }, { type: 'retry' })).toEqual(solved);
  });
});

describe('next', () => {
  it('only advances when the current question is solved', () => {
    const s = start([mc('a', 't', 1), mc('b', 't', 1)]);
    expect(run(s, { type: 'next' })).toEqual(s);
    const wrong = run(s, { type: 'pick', option: 0 });
    expect(run(wrong, { type: 'next' }).index).toBe(0);
    const right = run(s, { type: 'pick', option: 1 }, { type: 'next' });
    expect(right.index).toBe(1);
    expect(right.finished).toBe(false);
  });

  it('past the last question sets finished and then ignores further actions', () => {
    const s = run(start([mc('a', 't', 1)]), { type: 'pick', option: 1 }, { type: 'next' });
    expect(s.finished).toBe(true);
    expect(s.index).toBe(0);
    expect(run(s, { type: 'pick', option: 0 }, { type: 'next' })).toEqual(s);
  });
});

describe('drillSummary', () => {
  it('counts first-try correct, lists missed, and counts by topic', () => {
    let s = start([mc('a', 'x', 1), mc('b', 'x', 1), mc('c', 'y', 1), mc('d', 'y', 1)]);
    s = run(s, { type: 'pick', option: 1 }, { type: 'next' }); // a right
    s = run(s, { type: 'pick', option: 0 }, { type: 'retry' }, { type: 'pick', option: 1 }, { type: 'next' }); // b missed
    s = run(s, { type: 'pick', option: 1 }, { type: 'next' }); // c right
    s = run(s, { type: 'pick', option: 1 }, { type: 'next' }); // d right
    expect(s.finished).toBe(true);
    const sum = drillSummary(s);
    expect(sum.total).toBe(4);
    expect(sum.correct).toBe(3);
    expect(sum.missed.map((q) => q.item.id)).toEqual(['b']);
    expect(sum.byTopic).toEqual({ x: 1, y: 2 });
  });

  it('a hint-assisted right answer still counts as correct', () => {
    const s = run(start([mc('a', 't', 1)]), { type: 'hint' }, { type: 'pick', option: 1 });
    expect(drillSummary(s).correct).toBe(1);
  });

  it('is zeroed for an empty drill', () => {
    expect(drillSummary(start([]))).toEqual({ correct: 0, total: 0, missed: [], byTopic: {} });
  });
});
