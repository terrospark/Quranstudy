import type { ReciteView } from '../../recite/useReciteSession';
import type { RecitePassage } from '../../recite/useRecitePassage';
import { initialTestState, testReducer, type TestAction, type TestState } from '../hifzTest';
import { gradeAyah, mergeTallies, reviewResultFor, talliesFromRecite, talliesFromTest } from '../grade';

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
        { text: 'a1', key: '67:1:1', audioUrl: null },
        { text: 'a2', key: '67:1:2', audioUrl: null },
      ],
    },
    {
      verseKey: '67:2',
      number: 2,
      words: [
        { text: 'b1', key: '67:2:1', audioUrl: null },
        { text: 'b2', key: '67:2:2', audioUrl: null },
      ],
    },
  ],
};

const run = (s: TestState, ...actions: TestAction[]) => actions.reduce(testReducer, s);
const start = () => initialTestState(passage, 'word');

describe('talliesFromTest', () => {
  it('counts a missed word as missed and the ayah grades again', () => {
    const s = run(start(), { type: 'reveal' }, { type: 'dontKnow' }, { type: 'reveal' }, { type: 'reveal' });
    const t = talliesFromTest(s);
    expect(t).toEqual([
      { verseKey: '67:1', words: 2, missed: 1, hinted: 0 },
      { verseKey: '67:2', words: 2, missed: 0, hinted: 0 },
    ]);
    expect(gradeAyah(t[0])).toBe('again');
  });

  it('counts a hint without a miss as hinted', () => {
    const s = run(start(), { type: 'hint' }, { type: 'reveal' });
    expect(talliesFromTest(s)[0]).toEqual({ verseKey: '67:1', words: 1, missed: 0, hinted: 1 });
  });

  it('counts a hinted and missed word in both tallies', () => {
    const s = run(start(), { type: 'hint' }, { type: 'dontKnow' });
    expect(talliesFromTest(s)[0]).toEqual({ verseKey: '67:1', words: 1, missed: 1, hinted: 1 });
  });

  it('does not count untested words, and drops ayat with none', () => {
    const s = run(initialTestState(passage, 'word', 2), { type: 'reveal' }, { type: 'dontKnow' });
    expect(talliesFromTest(s)).toEqual([{ verseKey: '67:2', words: 2, missed: 1, hinted: 0 }]);
    expect(talliesFromTest(initialTestState(passage, 'word', 4))).toEqual([]);
  });

  it('does not count words not yet revealed', () => {
    const s = run(start(), { type: 'reveal' });
    expect(talliesFromTest(s)).toEqual([{ verseKey: '67:1', words: 1, missed: 0, hinted: 0 }]);
  });

  it('follows a missed word flipped back to shown', () => {
    const s = run(start(), { type: 'dontKnow' }, { type: 'toggleMissed', index: 0 });
    expect(talliesFromTest(s)[0].missed).toBe(0);
  });
});

describe('talliesFromRecite', () => {
  const view: Pick<ReciteView, 'words'> = {
    words: [
      { key: 'a', text: 'a1', ayah: 1, state: 'said', slipped: false, paused: false, corrected: false },
      { key: 'b', text: 'a2', ayah: 1, state: 'helped', slipped: false, paused: false, corrected: false },
      { key: 'c', text: 'b1', ayah: 2, state: 'said', slipped: false, paused: false, corrected: false },
      { key: 'd', text: 'b2', ayah: 2, state: 'hidden', slipped: false, paused: false, corrected: false },
    ],
  };

  it('recite helped words count as hints and unsaid words as missed', () => {
    expect(talliesFromRecite(view, passage)).toEqual([
      { verseKey: '67:1', words: 2, missed: 0, hinted: 1, shown: 1, slipped: 0 },
      { verseKey: '67:2', words: 2, missed: 1, hinted: 0, shown: 0, slipped: 0 },
    ]);
  });

  it('counts the current word as missed too', () => {
    const v: Pick<ReciteView, 'words'> = { words: [{ key: 'a', text: 'a1', ayah: 1, state: 'current', slipped: false, paused: false, corrected: false }] };
    expect(talliesFromRecite(v, passage)).toEqual([{ verseKey: '67:1', words: 1, missed: 1, hinted: 0, shown: 0, slipped: 0 }]);
  });

  it('a retry word left unsaid is missed', () => {
    const v: Pick<ReciteView, 'words'> = { words: [{ key: 'a', text: 'a1', ayah: 1, state: 'retry', slipped: false, paused: false, corrected: false }] };
    expect(talliesFromRecite(v, passage)).toEqual([{ verseKey: '67:1', words: 1, missed: 1, hinted: 0, shown: 0, slipped: 0 }]);
  });

  it('a slipped word that was then said counts as hinted, not missed', () => {
    const v: Pick<ReciteView, 'words'> = { words: [{ key: 'a', text: 'a1', ayah: 1, state: 'said', slipped: true, paused: false, corrected: false }] };
    expect(talliesFromRecite(v, passage)).toEqual([{ verseKey: '67:1', words: 1, missed: 0, hinted: 1, shown: 0, slipped: 1 }]);
  });

  it('drops words of an ayah the passage does not have', () => {
    const v: Pick<ReciteView, 'words'> = { words: [{ key: 'x', text: 'x', ayah: 9, state: 'said', slipped: false, paused: false, corrected: false }] };
    expect(talliesFromRecite(v, passage)).toEqual([]);
  });
});

describe('gradeAyah', () => {
  it('a missed word grades again', () => {
    expect(gradeAyah({ verseKey: '1:1', words: 3, missed: 1, hinted: 1 })).toBe('again');
  });
  it('a hint without a miss grades hard', () => {
    expect(gradeAyah({ verseKey: '1:1', words: 3, missed: 0, hinted: 1 })).toBe('hard');
  });
  it('a slipped word grades the ayah hard', () => {
    const v: Pick<ReciteView, 'words'> = {
      words: [
        { key: 'a', text: 'a1', ayah: 1, state: 'said', slipped: true, paused: false, corrected: false },
        { key: 'b', text: 'a2', ayah: 1, state: 'said', slipped: false, paused: false, corrected: false },
      ],
    };
    const [tally] = talliesFromRecite(v, passage);
    expect(gradeAyah(tally!)).toBe('hard');
  });
  it('no help grades good', () => {
    expect(gradeAyah({ verseKey: '1:1', words: 3, missed: 0, hinted: 0 })).toBe('good');
  });
});

describe('reviewResultFor', () => {
  it('nothing is sent for a Learning or unknown ayah', () => {
    for (const g of ['again', 'hard', 'good'] as const) {
      expect(reviewResultFor(g, 'learning', '2026-01-01', '2026-01-02')).toBeNull();
      expect(reviewResultFor(g, 'new', '2026-01-01', '2026-01-02')).toBeNull();
      expect(reviewResultFor(g, undefined, '2026-01-01', '2026-01-02')).toBeNull();
    }
  });
  it('again and hard send hard', () => {
    expect(reviewResultFor('again', 'memorized', '2026-02-01', '2026-01-02')).toBe('hard');
    expect(reviewResultFor('hard', 'memorized', null, '2026-01-02')).toBe('hard');
  });
  it('good sends good only when due or overdue', () => {
    expect(reviewResultFor('good', 'memorized', '2026-01-02', '2026-01-02')).toBe('good');
    expect(reviewResultFor('good', 'memorized', '2026-01-01', '2026-01-02')).toBe('good');
    expect(reviewResultFor('good', 'memorized', '2026-01-03', '2026-01-02')).toBeNull();
    expect(reviewResultFor('good', 'memorized', null, '2026-01-02')).toBeNull();
  });
});

describe('mergeTallies', () => {
  it('sums the fields of tallies for the same ayah and keeps first-seen order', () => {
    const merged = mergeTallies([
      { verseKey: '1:2', words: 1, missed: 0, hinted: 0 },
      { verseKey: '1:3', words: 1, missed: 1, hinted: 0 },
      { verseKey: '1:2', words: 3, missed: 1, hinted: 2 },
    ]);
    expect(merged).toEqual([
      { verseKey: '1:2', words: 4, missed: 1, hinted: 2 },
      { verseKey: '1:3', words: 1, missed: 1, hinted: 0 },
    ]);
  });

  it('carries shown and slipped through and sums them', () => {
    const merged = mergeTallies([
      { verseKey: '1:2', words: 2, missed: 0, hinted: 2, shown: 1, slipped: 1 },
      { verseKey: '1:2', words: 2, missed: 0, hinted: 1, shown: 0, slipped: 1 },
      { verseKey: '1:3', words: 1, missed: 0, hinted: 1, shown: 1, slipped: 0 },
    ]);
    expect(merged).toEqual([
      { verseKey: '1:2', words: 4, missed: 0, hinted: 3, shown: 1, slipped: 2 },
      { verseKey: '1:3', words: 1, missed: 0, hinted: 1, shown: 1, slipped: 0 },
    ]);
  });

  it('leaves shown and slipped off tallies that never had them', () => {
    const merged = mergeTallies([
      { verseKey: '1:2', words: 1, missed: 0, hinted: 1 },
      { verseKey: '1:2', words: 1, missed: 0, hinted: 0 },
    ]);
    expect(merged).toEqual([{ verseKey: '1:2', words: 2, missed: 0, hinted: 1 }]);
    expect(merged[0]).not.toHaveProperty('shown');
  });

  it('does not change its input', () => {
    const input = [
      { verseKey: '1:2', words: 1, missed: 0, hinted: 0 },
      { verseKey: '1:2', words: 1, missed: 1, hinted: 0 },
    ];
    mergeTallies(input);
    expect(input[0]).toEqual({ verseKey: '1:2', words: 1, missed: 0, hinted: 0 });
  });
});
