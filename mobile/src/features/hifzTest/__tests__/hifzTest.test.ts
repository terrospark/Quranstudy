import type { RecitePassage } from '../../recite/useRecitePassage';
import { initialTestState, testReducer, testWords, untested } from '../hifzTest';

// Two ayat: 67:1 has three words, 67:2 has two.
const passage: RecitePassage = {
  chapter: 67,
  surahName: 'Al-Mulk',
  from: 1,
  to: 2,
  ayat: [
    {
      verseKey: '67:1',
      number: 1,
      words: [
        { text: 'a1', key: '67:1:1', audioUrl: 'u1' },
        { text: 'a2', key: '67:1:2', audioUrl: null },
        { text: 'a3', key: '67:1:3', audioUrl: 'u3' },
      ],
    },
    {
      verseKey: '67:2',
      number: 2,
      words: [
        { text: 'b1', key: '67:2:1', audioUrl: 'v1' },
        { text: 'b2', key: '67:2:2', audioUrl: 'v2' },
      ],
    },
  ],
};

const fresh = (unit: 'word' | 'ayah' = 'word', startAt?: number) => initialTestState(passage, unit, startAt);

it('flattens the passage into words, keeping text untouched', () => {
  const w = testWords(passage);
  expect(w.map((x) => x.text)).toEqual(['a1', 'a2', 'a3', 'b1', 'b2']);
  expect(w[3]).toEqual({ key: '67:2:1', text: 'b1', audioUrl: 'v1', ayah: 2, verseKey: '67:2' });
});

it('starts with every word hidden', () => {
  const s = fresh();
  expect(s.marks).toEqual(['hidden', 'hidden', 'hidden', 'hidden', 'hidden']);
  expect(s.cursor).toBe(0);
  expect(s.help).toEqual([0, 0, 0, 0, 0]);
  expect(s.complete).toBe(false);
});

it('word unit reveals one word per tap', () => {
  let s = testReducer(fresh(), { type: 'reveal' });
  expect(s.marks).toEqual(['shown', 'hidden', 'hidden', 'hidden', 'hidden']);
  expect(s.cursor).toBe(1);
  s = testReducer(s, { type: 'reveal' });
  expect(s.cursor).toBe(2);
});

it('ayah unit reveals the rest of the current ayah', () => {
  let s = testReducer(fresh('ayah'), { type: 'reveal' });
  expect(s.marks).toEqual(['shown', 'shown', 'shown', 'hidden', 'hidden']);
  expect(s.cursor).toBe(3);
  s = testReducer(fresh('ayah', 1), { type: 'reveal' });
  expect(s.cursor).toBe(3);
  expect(s.marks.slice(1, 3)).toEqual(['shown', 'shown']);
});

it('first hint makes the next word faint, a second marks audio used, a third does nothing more', () => {
  let s = testReducer(fresh(), { type: 'hint' });
  expect(s.marks[0]).toBe('faint');
  expect(s.help[0]).toBe(1);
  expect(s.cursor).toBe(0);
  s = testReducer(s, { type: 'hint' });
  expect(s.marks[0]).toBe('faint');
  expect(s.help[0]).toBe(2);
  const third = testReducer(s, { type: 'hint' });
  expect(third).toEqual(s);
});

it('hint in ayah unit acts on the next hidden word', () => {
  let s = testReducer(fresh('ayah', 1), { type: 'hint' });
  expect(s.marks[1]).toBe('faint');
  expect(s.help).toEqual([0, 1, 0, 0, 0]);
});

it("don't know reveals as missed", () => {
  let s = testReducer(fresh(), { type: 'dontKnow' });
  expect(s.marks[0]).toBe('missed');
  expect(s.cursor).toBe(1);
  s = testReducer(fresh('ayah'), { type: 'dontKnow' });
  expect(s.marks).toEqual(['missed', 'missed', 'missed', 'hidden', 'hidden']);
  expect(s.cursor).toBe(3);
});

it('a faint word revealed stays hinted', () => {
  let s = testReducer(fresh(), { type: 'hint' });
  s = testReducer(s, { type: 'reveal' });
  expect(s.marks[0]).toBe('shown');
  expect(s.help[0]).toBe(1);
  s = testReducer(s, { type: 'hint' });
  s = testReducer(s, { type: 'dontKnow' });
  expect(s.marks[1]).toBe('missed');
  expect(s.help[1]).toBe(1);
});

it('hint with nothing left to reveal is a no-op', () => {
  let s = fresh();
  for (let i = 0; i < 5; i++) s = testReducer(s, { type: 'reveal' });
  expect(testReducer(s, { type: 'hint' })).toEqual(s);
});

it('toggleMissed flips a revealed word and ignores hidden ones', () => {
  let s = testReducer(fresh(), { type: 'reveal' });
  s = testReducer(s, { type: 'toggleMissed', index: 0 });
  expect(s.marks[0]).toBe('missed');
  s = testReducer(s, { type: 'toggleMissed', index: 0 });
  expect(s.marks[0]).toBe('shown');
  const same = testReducer(s, { type: 'toggleMissed', index: 1 });
  expect(same).toEqual(s);
  expect(testReducer(s, { type: 'toggleMissed', index: 99 })).toEqual(s);
});

it('startFrom shows earlier words as untested and hides the rest', () => {
  let s = testReducer(fresh(), { type: 'reveal' });
  s = testReducer(s, { type: 'hint' });
  s = testReducer(s, { type: 'startFrom', index: 2 });
  expect(s.marks).toEqual(['shown', 'shown', 'hidden', 'hidden', 'hidden']);
  expect(s.cursor).toBe(2);
  expect(s.help).toEqual([0, 0, 0, 0, 0]);
  expect([...untested(s)]).toEqual([0, 1]);
  expect(testReducer(s, { type: 'toggleMissed', index: 0 })).toEqual(s);
  expect(fresh('word', 2)).toEqual(s);
});

it('completes after the last word and ignores further reveals', () => {
  let s = fresh();
  for (let i = 0; i < 5; i++) s = testReducer(s, { type: 'reveal' });
  expect(s.complete).toBe(true);
  expect(s.cursor).toBe(5);
  expect(testReducer(s, { type: 'reveal' })).toEqual(s);
  expect(testReducer(s, { type: 'dontKnow' })).toEqual(s);
  expect(testReducer(s, { type: 'startFrom', index: 1 })).toEqual(s);
  // Marking a word missed is still possible on the summary.
  expect(testReducer(s, { type: 'toggleMissed', index: 4 }).marks[4]).toBe('missed');
});

it('restart hides everything and clears help', () => {
  let s = testReducer(fresh(), { type: 'hint' });
  s = testReducer(s, { type: 'startFrom', index: 3 });
  s = testReducer(s, { type: 'dontKnow' });
  s = testReducer(s, { type: 'restart' });
  expect(s).toEqual(fresh());
  expect(untested(s).size).toBe(0);
});
