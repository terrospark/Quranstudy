import { goodCount, initialReviewState, resultsInOrder, reviewReducer, type ReviewAction, type ReviewState } from '../session';

const run = (state: ReviewState, ...actions: ReviewAction[]) => actions.reduce(reviewReducer, state);

describe('reviewReducer', () => {
  const start = initialReviewState(['67:1', '67:2', '67:3']);

  it('starts on the first ayah, hidden, with nothing answered', () => {
    expect(start).toEqual({
      queue: ['67:1', '67:2', '67:3'],
      index: 0,
      shown: 0,
      revealed: false,
      answered: {},
      pending: null,
      failed: null,
      done: false,
    });
  });

  it('uncovers a word at a time and reveals at the last; the next ayah starts covered', () => {
    let s = reviewReducer(initialReviewState(['67:1', '67:2']), { type: 'hint' });
    expect([s.shown, s.revealed]).toEqual([1, false]);
    // Tapping again while the ayah is still on its way asks for no more.
    expect(reviewReducer(s, { type: 'hint' })).toBe(s);
    s = reviewReducer(s, { type: 'hint', total: 2 });
    expect([s.shown, s.revealed]).toEqual([2, true]);
    s = reviewReducer(reviewReducer(s, { type: 'answer', key: '67:1', result: 'hard' }), { type: 'answerOk', key: '67:1' });
    expect([s.index, s.shown, s.revealed]).toEqual([1, 0, false]);
  });

  it('drops repeated keys so no ayah can be counted twice', () => {
    expect(initialReviewState(['67:1', '67:1', '67:2']).queue).toEqual(['67:1', '67:2']);
  });

  it('an empty queue is already done', () => {
    expect(initialReviewState([]).done).toBe(true);
  });

  it('reveal → answer → answerOk advances to the next ayah, hidden again', () => {
    const revealed = run(start, { type: 'reveal' });
    expect(revealed.revealed).toBe(true);
    const sent = run(revealed, { type: 'answer', key: '67:1', result: 'good' });
    expect(sent).toMatchObject({ index: 0, pending: '67:1', answered: { '67:1': 'good' } });
    const next = run(sent, { type: 'answerOk', key: '67:1' });
    expect(next).toMatchObject({ index: 1, revealed: false, pending: null, failed: null, done: false });
  });

  it('ignores an answer before reveal', () => {
    expect(run(start, { type: 'answer', key: '67:1', result: 'good' })).toBe(start);
  });

  it('ignores a second answer while one is pending', () => {
    const sent = run(start, { type: 'reveal' }, { type: 'answer', key: '67:1', result: 'hard' });
    expect(run(sent, { type: 'answer', key: '67:1', result: 'good' })).toBe(sent);
    expect(sent.answered['67:1']).toBe('hard');
  });

  it('answerFail keeps the card and marks it failed; retry re-sends the same result', () => {
    const sent = run(start, { type: 'reveal' }, { type: 'answer', key: '67:1', result: 'hard' });
    const failed = run(sent, { type: 'answerFail', key: '67:1' });
    expect(failed).toMatchObject({ index: 0, revealed: true, pending: null, failed: '67:1' });
    expect(failed.answered['67:1']).toBe('hard');
    // A new answer is not taken while the failed one waits for retry.
    expect(run(failed, { type: 'answer', key: '67:1', result: 'good' })).toBe(failed);
    const retried = run(failed, { type: 'retry' });
    expect(retried).toMatchObject({ index: 0, pending: '67:1', failed: null });
    expect(retried.answered['67:1']).toBe('hard');
    expect(run(retried, { type: 'answerOk', key: '67:1' }).index).toBe(1);
  });

  it('ignores retry when nothing failed, and stale results for another ayah', () => {
    expect(run(start, { type: 'retry' })).toBe(start);
    const sent = run(start, { type: 'reveal' }, { type: 'answer', key: '67:1', result: 'good' });
    expect(run(sent, { type: 'answerOk', key: '67:9' })).toBe(sent);
    expect(run(sent, { type: 'answerFail', key: '67:9' })).toBe(sent);
  });

  it('the last answerOk ends the session, and the counts are right', () => {
    const answer = (key: string, result: 'good' | 'hard'): ReviewAction[] => [
      { type: 'reveal' },
      { type: 'answer', key, result },
      { type: 'answerOk', key },
    ];
    const two = run(start, ...answer('67:1', 'good'), ...answer('67:2', 'hard'));
    expect(two.done).toBe(false);
    expect(goodCount(two)).toBe(1);
    const end = run(two, ...answer('67:3', 'good'));
    expect(end.done).toBe(true);
    expect(end.index).toBe(3);
    expect(goodCount(end)).toBe(2);
    expect(Object.keys(end.answered)).toHaveLength(3);
  });

  it('counts only saved answers, not a pending or failed one', () => {
    const sent = run(start, { type: 'reveal' }, { type: 'answer', key: '67:1', result: 'good' });
    expect(goodCount(sent)).toBe(0);
    expect(goodCount(run(sent, { type: 'answerFail', key: '67:1' }))).toBe(0);
  });

  it('close mid-session ends it, keeping saved answers and dropping an unsaved one', () => {
    const sent = run(
      start,
      { type: 'reveal' },
      { type: 'answer', key: '67:1', result: 'good' },
      { type: 'answerOk', key: '67:1' },
      { type: 'reveal' },
      { type: 'answer', key: '67:2', result: 'good' },
      { type: 'answerFail', key: '67:2' },
    );
    const closed = run(sent, { type: 'close' });
    expect(closed).toMatchObject({ done: true, pending: null, failed: null, answered: { '67:1': 'good' } });
    expect(goodCount(closed)).toBe(1);
  });

  it('ignores everything once done', () => {
    const closed = run(start, { type: 'close' });
    expect(run(closed, { type: 'reveal' })).toBe(closed);
  });

  it('restart runs the same ayat again from the first, but only once the session is done', () => {
    expect(run(start, { type: 'restart' })).toBe(start);
    const ended = run(
      start,
      { type: 'reveal' },
      { type: 'answer', key: '67:1', result: 'good' },
      { type: 'answerOk', key: '67:1' },
      { type: 'close' },
    );
    expect(resultsInOrder(ended)).toEqual(['good', null, null]);
    expect(run(ended, { type: 'restart' })).toEqual(start);
  });
});
