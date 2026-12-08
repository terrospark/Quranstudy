import { countMarks, marksOf, replayDelays, REPLAY_MS } from '../reciteMarks';
import type { ReciteWord, ReciteWordState } from '../useReciteSession';

const w = (state: ReciteWordState, extra: Partial<ReciteWord> = {}): ReciteWord => ({
  key: Math.random().toString(),
  text: 'x',
  ayah: 1,
  state,
  slipped: false,
  paused: false,
  corrected: false,
  ...extra,
});

describe('marksOf', () => {
  it('a clean recitation has no marks', () => {
    const words = [w('said'), w('said'), w('said')];
    expect(marksOf(words)).toEqual([]);
    expect(countMarks(marksOf(words))).toEqual({ pause: 0, slip: 0, peek: 0, saidForYou: 0 });
  });

  it('marks pauses, slips, peeks and words said for the learner, in passage order', () => {
    const words = [
      w('said'),
      w('said', { paused: true }),
      w('said', { slipped: true }),
      w('helped'),
      w('helped', { corrected: true }),
      w('said', { paused: true, slipped: true }),
      w('current'),
    ];
    expect(marksOf(words)).toEqual([
      { index: 1, kind: 'pause' },
      { index: 2, kind: 'slip' },
      { index: 3, kind: 'peek' },
      { index: 4, kind: 'saidForYou' },
      { index: 5, kind: 'pause' },
      { index: 5, kind: 'slip' },
    ]);
    expect(countMarks(marksOf(words))).toEqual({ pause: 2, slip: 2, peek: 1, saidForYou: 1 });
  });

  it('only words already said carry marks', () => {
    expect(marksOf([w('retry', { slipped: true }), w('hidden', { paused: true })])).toEqual([]);
  });
});

describe('replayDelays', () => {
  it('fluent words go quickly; help and pauses take longer', () => {
    const words = [w('said'), w('helped'), w('said', { paused: true }), w('helped', { corrected: true })];
    expect(replayDelays(words)).toEqual([REPLAY_MS.word, REPLAY_MS.helped, REPLAY_MS.paused, REPLAY_MS.helped]);
  });
});
