import type { Word } from '../../../../api/types';
import { catchOptions, isLong, pairWords, pickWords, rightPlaces, stepsOf, windowAround, type RoundAnswer } from '../round';
import { answeredOn, useTodayStore, waiting } from '../todayStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const due = (n: number) => Array.from({ length: n }, (_, i) => ({ lemma: `d${i}`, example: `2:${i + 1}:1` }));
const path = (n: number) => Array.from({ length: n }, (_, i) => ({ lemma: `n${i}`, example: `3:${i + 1}:1`, state: 'new' as const }));
const w = (position: number, text = `w${position}`, meaning = `m${position}`, charType = 'word') =>
  ({ position, location: `1:1:${position}`, charType, textUthmani: text, translation: { text: meaning } }) as unknown as Word;
const missed: RoundAnswer = { correct: false, requestId: 'r', sent: true };

describe('the words of a round', () => {
  it('takes six of 200 due words and nothing new', () => {
    const words = pickWords(due(200), path(9), 10);
    expect(words.map((x) => x.lemma)).toEqual(['d0', 'd1', 'd2', 'd3', 'd4', 'd5']);
  });
  it('fills with at most three new words, and never more than today allows', () => {
    expect(pickWords(due(1), path(9), 10).map((x) => x.lemma)).toEqual(['d0', 'n0', 'n1', 'n2']);
    expect(pickWords(due(5), path(9), 10)).toHaveLength(6);
    expect(pickWords([], path(9), 1)).toHaveLength(1);
    expect(pickWords([], path(9), 0)).toEqual([]);
  });
  it('leaves out words answered today, repeats, and words with no place in the Mushaf', () => {
    expect(pickWords([...due(2), ...due(1), { lemma: 'x', example: '' }], [], 0, ['d1']).map((x) => x.lemma)).toEqual(['d0']);
  });
});

describe('the order of a round', () => {
  it('hears a new word before asking it, with something between, and ends with Pairs', () => {
    const steps = stepsOf(pickWords(due(2), path(9), 10), {});
    for (const n of ['n0', 'n1', 'n2']) {
      const heard = steps.findIndex((s) => s.game === 'catch' && s.lemma === n);
      const asked = steps.findIndex((s) => s.game === 'find' && s.lemma === n);
      expect(heard).toBeGreaterThanOrEqual(0);
      expect(asked).toBeGreaterThan(heard + (n === 'n2' ? 0 : 1));
    }
    expect(steps[steps.length - 1]).toEqual({ game: 'pairs' });
  });
  it('asks every word exactly once when nothing is missed', () => {
    for (const [d, n] of [[6, 0], [0, 3], [1, 3], [3, 3], [5, 1], [1, 0], [0, 1]]) {
      const words = pickWords(due(d), path(n), 10);
      const asked = stepsOf(words, {}).flatMap((s) => (s.game === 'find' ? [s.lemma] : []));
      expect([...asked].sort()).toEqual(words.map((x) => x.lemma).sort());
    }
  });
  it('brings a missed word back once, without moving the steps before it', () => {
    const words = pickWords(due(6), [], 0);
    const before = stepsOf(words, {});
    const after = stepsOf(words, { d2: missed });
    expect(after.slice(0, before.length - 1)).toEqual(before.slice(0, -1));
    expect(after.filter((s) => 'again' in s)).toEqual([{ game: 'find', lemma: 'd2', again: true }]);
  });
});

describe('fair questions', () => {
  it('counts every word of the ayah that reads or means the same as right', () => {
    const words = [w(1, 'a', 'and mercy'), w(2, 'b', 'And Mercy,'), w(3, 'a', 'x'), w(4, 'c', 'y'), w(5, '5', '', 'end')];
    expect(rightPlaces(words, '1:1:1')).toEqual(['1:1:1', '1:1:2', '1:1:3']);
  });
  it('takes "He" and "and He" as one answer, but not "from Him" and "to Him"', () => {
    const words = [w(1, 'a', 'He'), w(2, 'b', 'and He'), w(3, 'c', '(is) He'), w(4, 'd', 'from Him'), w(5, 'e', 'to Him')];
    expect(rightPlaces(words, '1:1:1')).toEqual(['1:1:1', '1:1:2', '1:1:3']);
    expect(rightPlaces(words, '1:1:4')).toEqual(['1:1:4']);
    expect(catchOptions(words[0], words.slice(1)).map((o) => o.location)).not.toContain('1:1:2');
  });
  it('shows four neighbours of a long ayah, the word among them, in order', () => {
    const words = Array.from({ length: 128 }, (_, i) => w(i + 1));
    expect(isLong(words)).toBe(true);
    for (const p of [1, 2, 64, 127, 128]) {
      const shown = windowAround(words, `1:1:${p}`);
      expect(shown).toHaveLength(4);
      expect(shown.map((x) => x.position)).toContain(p);
      expect(shown.map((x) => x.position)).toEqual([...shown.map((x) => x.position)].sort((a, b) => a - b));
    }
  });
  it('never offers a second right answer', () => {
    const options = catchOptions(w(1, 'a', 'one'), [w(2, 'a', 'z'), w(3, 'b', 'One'), w(4, 'c', ''), w(5, 'd', 'two'), w(6, 'e', 'two'), w(7, 'f', 'three')]);
    expect(options.map((o) => o.position).sort()).toEqual([1, 5, 7]);
    expect(pairWords([w(1, 'a', 'one'), w(2, 'b', 'one'), w(3, 'c', 'two')]).map((x) => x.position)).toEqual([1, 3]);
  });
});

describe('the saved round', () => {
  const s = () => useTodayStore.getState();
  beforeEach(() => useTodayStore.setState({ rounds: {}, unsent: {} }));
  it('keeps the first answer and its request id', () => {
    s().deal('a', '2026-12-23', pickWords(due(2), [], 0));
    s().answer('a', 'd0', false, 'r1');
    s().answer('a', 'd0', true, 'r2');
    expect(waiting(s(), 'a')).toEqual([expect.objectContaining({ lemma: 'd0', correct: false, requestId: 'r1' })]);
    s().sent('a', 'r1');
    expect(waiting(s(), 'a')).toEqual([]);
  });
  it('carries an unsent answer over a new deal, and forgets a removed Learner', () => {
    s().deal('a', '2026-12-23', pickWords(due(2), [], 0));
    s().answer('a', 'd0', true, 'r1');
    s().deal('a', '2026-12-23', pickWords(due(2), [], 0, ['d0']));
    expect(waiting(s(), 'a').map((x) => x.requestId)).toEqual(['r1']);
    expect(answeredOn(s().rounds.a, '2026-12-23')).toEqual(['d0']);
    expect(answeredOn(s().rounds.a, '2026-12-24')).toEqual([]);
    expect(waiting(s(), 'b')).toEqual([]);
    s().forget('a');
    expect(s().rounds.a ?? s().unsent.a).toBeUndefined();
  });
});
