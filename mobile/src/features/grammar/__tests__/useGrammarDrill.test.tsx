import { act, renderHook } from '@testing-library/react-native';
import {
  useGrammarCatalog,
  useGrammarProgress,
  useReviewGrammarItem,
  type GrammarCatalog,
  type GrammarItem,
  type GrammarProgress,
  type GrammarTopic,
} from '../../../api/grammar';
import { useActiveLearnerId, useChapters } from '../../../api/queries';
import { haptics } from '../../../haptics';
import { waitFor } from '../../../test-utils/waitFor';
import { useGrammarDrill, type DrillView } from '../useGrammarDrill';
import { useVisits } from '../visitStore';
import { localDate } from '../../../api/dates';

// Grading is once per item per day on this phone; each test starts with none graded.
beforeEach(() => useVisits.setState({ graded: {}, pinned: {} }));

jest.mock('../../../api/queries', () => ({ useActiveLearnerId: jest.fn(), useChapters: jest.fn() }));
jest.mock('../../../api/grammar', () => ({
  ...jest.requireActual('../../../api/grammar'),
  useGrammarCatalog: jest.fn(),
  useGrammarProgress: jest.fn(),
  useReviewGrammarItem: jest.fn(),
}));
let mockNextId = 0;
jest.mock('../../../api/vocab', () => ({ createReviewRequestId: jest.fn(() => `req-${++mockNextId}`) }));
jest.mock('../../../haptics', () => ({
  haptics: { success: jest.fn(), warn: jest.fn(), complete: jest.fn(), select: jest.fn() },
}));

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const src = { kind: 'invented' } as const;
const topic = (id: string, order: number): GrammarTopic => ({
  id, level: 'beginner', order, title: `Topic ${id}`, arabicTerm: 'ا', transliteration: id, rule: 'rule',
  examples: [{ arabic: 'ا', english: 'a' }, { arabic: 'ب', english: 'b' }],
});
const mc: GrammarItem = {
  id: 'mc1', topic: 't1', type: 'multiple_choice', prompt: 'Pick', explanation: 'e', source: src,
  arabic: 'كِتَابٌ', options: ['noun', 'verb', 'particle'], answer: 1,
};
const build: GrammarItem = {
  id: 'b1', topic: 't1', type: 'build_sentence', prompt: 'Build it', explanation: 'e', english: 'The book',
  source: { kind: 'quran', chapter: 1, verse: 5 }, tokens: ['a', 'b', 'c'],
};
const tap: GrammarItem = {
  id: 'tap1', topic: 't2', type: 'tap_word', prompt: 'Tap the verb', explanation: 'e', source: src,
  words: ['x', 'y', 'z'], answer: 2,
};
const catalogOf = (items: GrammarItem[], topics = [topic('t1', 1), topic('t2', 2)]): GrammarCatalog => ({
  version: 1, topics, items, byId: new Map(items.map((i) => [i.id, i])),
});
const progressOf = (items: GrammarProgress['items'] = {}): GrammarProgress => ({ topics: {}, items });
const query = <T,>(over: Partial<{ data: T; error: Error | null; refetch: jest.Mock }> = {}) => ({
  data: undefined, error: null, refetch: jest.fn(), ...over,
});

const mutateAsync = jest.fn();
const catalogRefetch = jest.fn();
const progressRefetch = jest.fn();
let catalog = catalogOf([mc, build, tap]);
let progress = progressOf();

function mockQueries() {
  (useGrammarCatalog as jest.Mock).mockImplementation(() => query({ data: catalog, refetch: catalogRefetch }));
  (useGrammarProgress as jest.Mock).mockImplementation(() => query({ data: progress, refetch: progressRefetch }));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockNextId = 0;
  // 0.999 keeps every shuffle in catalog order, except build tokens which fall back to a rotation.
  jest.spyOn(Math, 'random').mockReturnValue(0.999);
  catalog = catalogOf([mc, build, tap]);
  progress = progressOf();
  progressRefetch.mockImplementation(async () => ({ data: progress }));
  mutateAsync.mockResolvedValue({ queued: false });
  (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
  (useChapters as jest.Mock).mockReturnValue({ data: [{ id: 1, nameSimple: 'Al-Fatiha' }] });
  (useReviewGrammarItem as jest.Mock).mockReturnValue({ mutateAsync });
  mockQueries();
});
afterEach(() => jest.restoreAllMocks());

type H = { result: { current: DrillView } };
const question = (h: H) => {
  const v = h.result.current;
  if (v.phase !== 'question') throw new Error(`phase is ${v.phase}`);
  return v;
};
const summary = (h: H) => {
  const v = h.result.current;
  if (v.phase !== 'summary') throw new Error(`phase is ${v.phase}`);
  return v;
};
const topicDrill = (topicId = 't1') => renderHook(() => useGrammarDrill({ topicId }));

/** Builds the right order for the question on screen (tokens a b c, shuffled by rotation to b c a). */
async function placeAll(h: H) {
  const q = question(h);
  const shuffled = q.question.shuffled!;
  const want = (q.question.item as Extract<GrammarItem, { type: 'build_sentence' }>).tokens;
  for (const token of want) await act(async () => { question(h).place(shuffled.indexOf(token)); });
}

describe('phases', () => {
  it('nolearner, loading, error and empty', async () => {
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    expect((await topicDrill()).result.current.phase).toBe('nolearner');
    (useActiveLearnerId as jest.Mock).mockReturnValue('L1');

    (useGrammarCatalog as jest.Mock).mockReturnValue(query());
    expect((await topicDrill()).result.current.phase).toBe('loading');

    (useGrammarCatalog as jest.Mock).mockReturnValue(query({ error: new Error('Offline'), refetch: catalogRefetch }));
    (useGrammarProgress as jest.Mock).mockReturnValue(query({ data: progress, refetch: progressRefetch }));
    const e = (await topicDrill()).result.current;
    expect(e.phase).toBe('error');
    if (e.phase === 'error') e.retry();
    expect(catalogRefetch).toHaveBeenCalled();
    expect(progressRefetch).toHaveBeenCalled();

    mockQueries();
    expect((await topicDrill('nope')).result.current.phase).toBe('empty');
    // Mixed practice with nothing started has nothing to draw from.
    expect((await renderHook(() => useGrammarDrill({}))).result.current.phase).toBe('empty');
  });

  it('shows the first question with its caption, topic and no save problem', async () => {
    const h = await topicDrill();
    expect(question(h)).toMatchObject({
      index: 0, total: 2, caption: null, topic: { id: 't1' }, answered: false, wasRight: false,
      hintOpen: false, saveFailed: false,
    });
    expect(question(h).question.item.id).toBe('mc1');
  });

  it('mixed practice draws from topics the learner has started', async () => {
    progress = progressOf({ tap1: { state: 'learning', dueOn: '2020-01-01' } });
    const h = await renderHook(() => useGrammarDrill({}));
    expect(question(h)).toMatchObject({ total: 1, topic: { id: 't2' } });
  });
});

describe('review sending', () => {
  it('sends the first check once per question, never again after wrong + retry', async () => {
    const h = await topicDrill();
    await act(async () => { question(h).pick(0); }); // wrong
    expect(mutateAsync).toHaveBeenCalledTimes(1);
    expect(mutateAsync).toHaveBeenLastCalledWith({ itemId: 'mc1', correctFirstTry: false, usedHint: false, requestId: 'req-1' });
    await act(async () => { question(h).retry(); });
    await act(async () => { question(h).pick(1); }); // right on the second go
    expect(question(h)).toMatchObject({ answered: true, wasRight: true });
    expect(mutateAsync).toHaveBeenCalledTimes(1);

    await act(async () => { question(h).next(); });
    await placeAll(h);
    await act(async () => { question(h).check(); });
    expect(mutateAsync).toHaveBeenCalledTimes(2);
    expect(mutateAsync).toHaveBeenLastCalledWith({ itemId: 'b1', correctFirstTry: true, usedHint: false, requestId: 'req-2' });
  });

  it('passes usedHint, and the hint opens and closes the rule card', async () => {
    const h = await topicDrill();
    await act(async () => { question(h).hint(); });
    expect(question(h).hintOpen).toBe(true);
    await act(async () => { question(h).closeHint(); });
    expect(question(h).hintOpen).toBe(false);
    await act(async () => { question(h).pick(1); });
    expect(mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ correctFirstTry: true, usedHint: true }));
  });

  it('opening the hint after the first check does not change what was sent', async () => {
    const h = await topicDrill();
    await act(async () => { question(h).pick(0); });
    await act(async () => { question(h).hint(); });
    await act(async () => { question(h).retry(); });
    await act(async () => { question(h).pick(1); });
    expect(mutateAsync).toHaveBeenCalledTimes(1);
    expect(mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ usedHint: false }));
  });

  it('a save failure does not block the drill; retrySave resends the same request id', async () => {
    mutateAsync.mockRejectedValueOnce(new Error('boom'));
    const h = await topicDrill();
    await act(async () => { question(h).pick(1); });
    await waitFor(() => expect(question(h).saveFailed).toBe(true));
    expect(question(h).answered).toBe(true);
    const first = mutateAsync.mock.calls[0][0];
    await act(async () => { question(h).retrySave(); });
    await waitFor(() => expect(question(h).saveFailed).toBe(false));
    expect(mutateAsync).toHaveBeenCalledTimes(2);
    expect(mutateAsync.mock.calls[1][0]).toEqual(first);
    // Still the same question; the learner can carry on.
    await act(async () => { question(h).next(); });
    expect(question(h).index).toBe(1);
  });

  it('a queued (offline) save counts as saved', async () => {
    mutateAsync.mockResolvedValue({ queued: true });
    const h = await topicDrill();
    await act(async () => { question(h).pick(1); });
    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    expect(question(h)).toMatchObject({ saveFailed: false, savedOffline: true });
  });

  it('an item already graded today (in a Visit, or saved earlier) is not sent again', async () => {
    useVisits.getState().markGraded('L1', 'mc1', localDate());
    const h = await topicDrill();
    await act(async () => { question(h).pick(1); });
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it('a saved answer counts as graded today for this Learner', async () => {
    const h = await topicDrill();
    await act(async () => { question(h).pick(1); });
    await waitFor(() => expect(useVisits.getState().graded['L1:mc1']).toBe(localDate()));
  });

  it('two taps in one tick send one review', async () => {
    const h = await topicDrill();
    await act(async () => {
      const q = question(h);
      q.pick(0);
      q.pick(1); // blocked: the first tap was wrong and the drill waits for retry
    });
    expect(mutateAsync).toHaveBeenCalledTimes(1);
    expect(mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ itemId: 'mc1', correctFirstTry: false }));
    expect(question(h).question.attempts).toBe(1);
  });

  it('a save that fails after Next shows as unsaved on the summary; retryUnsaved resends the same request id', async () => {
    mutateAsync.mockRejectedValueOnce(new Error('timeout'));
    const h = await topicDrill();
    await act(async () => { question(h).pick(1); });
    await act(async () => { question(h).next(); });
    await placeAll(h);
    await act(async () => { question(h).check(); });
    await act(async () => { question(h).next(); });
    await waitFor(() => expect(summary(h).unsaved).toBe(1));
    const first = mutateAsync.mock.calls[0][0];
    await act(async () => { await summary(h).retryUnsaved(); });
    expect(mutateAsync).toHaveBeenCalledTimes(3);
    expect(mutateAsync.mock.calls[2][0]).toEqual(first);
    await waitFor(() => expect(summary(h).unsaved).toBe(0));
    // A second call with nothing failed sends nothing.
    await act(async () => { await summary(h).retryUnsaved(); });
    expect(mutateAsync).toHaveBeenCalledTimes(3);
  });

  it('retryUnsaved refreshes newlyMastered from the refetched progress', async () => {
    mutateAsync.mockRejectedValueOnce(new Error('timeout'));
    const h = await topicDrill();
    await act(async () => { question(h).pick(1); });
    await act(async () => { question(h).next(); });
    await placeAll(h);
    await act(async () => { question(h).check(); });
    await act(async () => { question(h).next(); });
    await waitFor(() => expect(summary(h).unsaved).toBe(1));
    expect(summary(h).newlyMastered).toEqual([]);
    progressRefetch.mockImplementation(async () => ({
      data: progressOf({ mc1: { state: 'mastered', dueOn: 'x' } }),
    }));
    await act(async () => { await summary(h).retryUnsaved(); });
    expect(summary(h).newlyMastered).toEqual([{ topic: expect.objectContaining({ id: 't1' }), count: 1 }]);
  });

  it('retrySave with nothing to resend does nothing', async () => {
    const h = await topicDrill();
    await act(async () => { question(h).retrySave(); });
    expect(mutateAsync).not.toHaveBeenCalled();
  });
});

describe('answering', () => {
  it('after two wrong checks the answer is revealed and Next opens, with only the first check sent', async () => {
    const h = await topicDrill();
    await act(async () => { question(h).pick(0); });
    await act(async () => { question(h).retry(); });
    expect(question(h)).toMatchObject({ answered: false, revealed: false, question: { tried: [0] } });
    await act(async () => { question(h).pick(2); });
    expect(question(h)).toMatchObject({ answered: true, wasRight: false, revealed: true, question: { answer: { picked: 1 } } });
    // No retry once revealed; Next moves on.
    await act(async () => { question(h).retry(); });
    expect(question(h).revealed).toBe(true);
    expect(mutateAsync).toHaveBeenCalledTimes(1);
    expect(mutateAsync).toHaveBeenLastCalledWith(expect.objectContaining({ itemId: 'mc1', correctFirstTry: false }));
    await act(async () => { question(h).next(); });
    expect(question(h)).toMatchObject({ index: 1, answered: false, revealed: false });
  });

  it('blocks pick/place/unplace/check after a wrong answer until retry', async () => {
    const h = await topicDrill();
    await act(async () => { question(h).pick(0); });
    expect(question(h)).toMatchObject({ answered: true, wasRight: false });
    await act(async () => { question(h).pick(1); });
    expect(question(h)).toMatchObject({ answered: true, wasRight: false });
    expect(mutateAsync).toHaveBeenCalledTimes(1);
    expect(haptics.success).not.toHaveBeenCalled();
    await act(async () => { question(h).retry(); });
    expect(question(h).answered).toBe(false);
    await act(async () => { question(h).pick(1); });
    expect(question(h)).toMatchObject({ answered: true, wasRight: true });
  });

  it('blocks place and check on a wrong build until retry', async () => {
    const h = await topicDrill();
    await act(async () => { question(h).pick(1); });
    await act(async () => { question(h).next(); });
    const shuffled = question(h).question.shuffled!;
    // Place in shuffled order: wrong, as the shuffle never starts in the right order.
    for (let i = 0; i < shuffled.length; i++) await act(async () => { question(h).place(i); });
    await act(async () => { question(h).check(); });
    expect(question(h)).toMatchObject({ answered: true, wasRight: false });
    await act(async () => { question(h).unplace(0); });
    await act(async () => { question(h).check(); });
    expect(question(h).question.answer).toMatchObject({ kind: 'build', order: [0, 1, 2], pool: [] });
    expect(mutateAsync).toHaveBeenCalledTimes(2);
    await act(async () => { question(h).retry(); });
    expect(question(h).question.answer).toMatchObject({ kind: 'build', order: [], pool: [0, 1, 2] });
  });

  it('retry only works after a wrong check, and next only after a right one', async () => {
    const h = await topicDrill();
    await act(async () => { question(h).retry(); });
    await act(async () => { question(h).next(); });
    expect(question(h).index).toBe(0);
    await act(async () => { question(h).pick(0); });
    await act(async () => { question(h).next(); });
    expect(question(h).index).toBe(0);
  });

  it('shows the Quran caption with the chapter name', async () => {
    const h = await topicDrill();
    await act(async () => { question(h).pick(1); });
    await act(async () => { question(h).next(); });
    expect(question(h).caption).toBe('Al-Fatiha 1:5');
  });

  it('haptics: success on right, warning on wrong, complete at the end', async () => {
    const h = await topicDrill();
    await act(async () => { question(h).pick(0); });
    expect(haptics.warn).toHaveBeenCalledTimes(1);
    await act(async () => { question(h).retry(); });
    await act(async () => { question(h).pick(1); });
    expect(haptics.success).toHaveBeenCalledTimes(1);
    await act(async () => { question(h).next(); });
    await placeAll(h);
    await act(async () => { question(h).check(); });
    expect(haptics.complete).not.toHaveBeenCalled();
    await act(async () => { question(h).next(); });
    expect(haptics.complete).toHaveBeenCalledTimes(1);
    expect(h.result.current.phase).toBe('summary');
  });
});

describe('drill selection', () => {
  it('picks once: a progress refetch does not reshuffle or restart the drill', async () => {
    const h = await topicDrill();
    await act(async () => { question(h).pick(1); });
    await act(async () => { question(h).next(); });
    const before = question(h).question;
    progress = progressOf({ mc1: { state: 'mastered', dueOn: '2030-01-01' } });
    await h.rerender({});
    expect(question(h).index).toBe(1);
    expect(question(h).question).toBe(before);
  });
});

describe('summary', () => {
  async function finish(h: H, { wrongFirst }: { wrongFirst: boolean }) {
    await act(async () => { question(h).pick(wrongFirst ? 0 : 1); });
    if (wrongFirst) {
      await act(async () => { question(h).retry(); });
      await act(async () => { question(h).pick(1); });
    }
    await act(async () => { question(h).next(); });
    if (wrongFirst) {
      await act(async () => { question(h).place(0); }); // not in the right order
      await act(async () => { question(h).place(1); });
      await act(async () => { question(h).place(2); });
      await act(async () => { question(h).check(); });
      await act(async () => { question(h).retry(); });
    }
    await placeAll(h);
    await act(async () => { question(h).check(); });
    await act(async () => { question(h).next(); });
  }

  it('reports the score and the missed questions with their right answers', async () => {
    const h = await topicDrill();
    await finish(h, { wrongFirst: true });
    const s = summary(h);
    expect(s).toMatchObject({ correct: 0, total: 2 });
    expect(s.missed).toEqual([
      { arabic: 'كِتَابٌ', prompt: 'Pick', rightAnswer: 'verb', english: null, mushafItem: null },
      { arabic: null, prompt: 'Build it', rightAnswer: 'a b c', english: 'The book', mushafItem: null },
    ]);
  });

  it('counts first-try answers only', async () => {
    const h = await topicDrill();
    await finish(h, { wrongFirst: false });
    expect(summary(h)).toMatchObject({ correct: 2, total: 2, missed: [] });
  });

  it('refetches progress after every save settles, then reports newly mastered topics', async () => {
    const h = await topicDrill();
    let release!: () => void;
    mutateAsync.mockReturnValueOnce(new Promise((r) => (release = () => r({ queued: false }))));
    await act(async () => { question(h).pick(1); });
    await act(async () => { question(h).next(); });
    await placeAll(h);
    await act(async () => { question(h).check(); });
    await act(async () => { question(h).next(); });
    // The first save is still out, so progress is not refetched yet and nothing is claimed.
    expect(progressRefetch).not.toHaveBeenCalled();
    expect(summary(h).newlyMastered).toEqual([]);

    progress = progressOf({ mc1: { state: 'mastered', dueOn: 'x' }, b1: { state: 'mastered', dueOn: 'x' } });
    await act(async () => release());
    await waitFor(() => expect(summary(h).newlyMastered).toHaveLength(1));
    const s = summary(h);
    expect(progressRefetch).toHaveBeenCalledTimes(1);
    expect(s.newlyMastered).toEqual([{ topic: expect.objectContaining({ id: 't1' }), count: 2 }]);
    expect(s.topicMastered.map((t) => t.id)).toEqual(['t1']);
  });

  it('does not call a partly mastered topic complete', async () => {
    const h = await topicDrill();
    progressRefetch.mockImplementation(async () => ({
      data: progressOf({ mc1: { state: 'mastered', dueOn: 'x' }, b1: { state: 'learning', dueOn: 'x' } }),
    }));
    await finish(h, { wrongFirst: false });
    await waitFor(() => expect(summary(h).newlyMastered).toHaveLength(1));
    expect(summary(h).newlyMastered[0].count).toBe(1);
    expect(summary(h).topicMastered).toEqual([]);
  });

  it('practiceAgain re-picks from the latest progress and starts over', async () => {
    const h = await topicDrill();
    await finish(h, { wrongFirst: false });
    progress = progressOf({ mc1: { state: 'mastered', dueOn: '2030-01-01' } });
    await h.rerender({});
    await act(async () => { summary(h).practiceAgain(); });
    const q = question(h);
    expect(q).toMatchObject({ index: 0, total: 2, answered: false, hintOpen: false, saveFailed: false });
    // mastered mc1 goes to the back of the line, so the unseen question is first.
    expect(q.question.item.id).toBe('b1');
  });

  it('practiceAgain on nothing left shows the empty phase', async () => {
    catalog = catalogOf([mc], [topic('t1', 1)]);
    const h = await topicDrill();
    await act(async () => { question(h).pick(1); });
    await act(async () => { question(h).next(); });
    catalog = catalogOf([], [topic('t1', 1)]);
    await h.rerender({});
    await act(async () => { summary(h).practiceAgain(); });
    expect(h.result.current.phase).toBe('empty');
  });
});

describe('leaving and catalog changes', () => {
  it('done() on the summary calls onDone', async () => {
    const onDone = jest.fn();
    const h = await renderHook(() => useGrammarDrill({ topicId: 't1', onDone }));
    await act(async () => { question(h).pick(1); });
    await act(async () => { question(h).next(); });
    await placeAll(h);
    await act(async () => { question(h).check(); });
    await act(async () => { question(h).next(); });
    expect(onDone).not.toHaveBeenCalled();
    summary(h).done();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('shows error with retry when the current topic leaves the catalog', async () => {
    const h = await topicDrill();
    expect(question(h).index).toBe(0);
    catalog = catalogOf([mc, build, tap], [topic('t2', 2)]);
    await h.rerender({});
    const v = h.result.current;
    expect(v.phase).toBe('error');
    if (v.phase === 'error') v.retry();
    expect(catalogRefetch).toHaveBeenCalled();
  });

  it('a stale effect never rolls the session back after practiceAgain', async () => {
    const h = await topicDrill();
    await act(async () => { question(h).pick(1); });
    await act(async () => { question(h).next(); });
    await placeAll(h);
    await act(async () => { question(h).check(); });
    await act(async () => { question(h).next(); });
    await act(async () => { summary(h).practiceAgain(); });
    expect(question(h).index).toBe(0);
    await h.rerender({});
    await act(async () => { question(h).pick(1); });
    expect(question(h).answered).toBe(true);
  });

  it('losing the learner resets the drill', async () => {
    const h = await topicDrill();
    expect(question(h).index).toBe(0);
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await h.rerender({});
    expect(h.result.current.phase).toBe('nolearner');
    (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
    await h.rerender({});
    expect(question(h).index).toBe(0);
    expect(question(h).answered).toBe(false);
  });

  it('exposes pre-formatted options, feedback, and footer actions through QuestionView', async () => {
    const h = await topicDrill('t1');
    const q0 = question(h);
    expect(q0.feedback).toEqual({
      tone: 'idle',
      status: 'Not quite',
      showExplanation: false,
      body: 'Try again, or tap Hint',
    });
    expect(q0.actions).toEqual({ canRetry: false, canCheck: false, canAdvance: false, tryNumber: 0 });
    expect(q0.options.map((o) => o.mark)).toEqual([null, null, null]);

    const item = q0.question.item as { answer: number };
    const [w1, w2] = [0, 1, 2].filter((i) => i !== item.answer);

    // First wrong pick -> wrong tone, canRetry, locked options
    await act(async () => { q0.pick(w1); });
    expect(question(h).feedback.tone).toBe('wrong');
    expect(question(h).actions).toEqual({ canRetry: true, canCheck: false, canAdvance: false, tryNumber: 0 });
    expect(question(h).options[w1]).toMatchObject({ mark: 'wrong', locked: true });

    // Retry -> tried option stays dimmed & locked, tryNumber advances
    await act(async () => { question(h).retry(); });
    expect(question(h).actions.tryNumber).toBe(1);
    expect(question(h).options[w1]).toMatchObject({ mark: 'tried', locked: true });

    // Second wrong pick -> revealed tone, explanation shown, canAdvance
    await act(async () => { question(h).pick(w2); });
    expect(question(h).feedback.tone).toBe('revealed');
    expect(question(h).feedback.showExplanation).toBe(true);
    expect(question(h).actions).toEqual({ canRetry: false, canCheck: false, canAdvance: true, tryNumber: 1 });
  });
});
