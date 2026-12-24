import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AccessibilityInfo, StyleSheet, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ApiError } from '../../../../api/client';
import * as dates from '../../../../api/dates';
import { verseByKeyQuery } from '../../../../api/queries';
import { useAnswerWord, useStartWord, useVocabDue, useWordPath } from '../../../../api/vocab';
import { usePlayer } from '../../../../audio/player';
import { copy } from '../../../../copy';
import { stepsOf } from '../round';
import { PlayToday } from '../PlayToday';
import { TodayRound } from '../TodayRound';
import { useTodayStore } from '../todayStore';
import { useTodayRound } from '../useTodayRound';
import * as qcfFont from '../../../reader/qcfFont';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../../../haptics', () => ({ haptics: { select: jest.fn(), success: jest.fn(), warn: jest.fn() } }));
jest.mock('../../../../navigation/router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../../../api/vocab', () => ({
  ...jest.requireActual('../../../../api/vocab'),
  useVocabDue: jest.fn(),
  useWordPath: jest.fn(),
  useStartWord: jest.fn(),
  useAnswerWord: jest.fn(),
}));

// Placeholder letters, never Quran text: w1 to w5 of one ayah, with meanings m1 to m5.
const word = (n: number) => ({ id: n, position: n, location: `1:2:${n}`, charType: 'word', textUthmani: `w${n}`, audioUrl: `a${n}.mp3`, translation: { text: `m${n}` } });
const verse = { id: 1, verseKey: '1:2', verseNumber: 2, textUthmani: 'w1 w2 w3 w4 w5', words: [1, 2, 3, 4, 5].map(word), translations: [] };
const due = (...ns: number[]) => ns.map((n) => ({ itemType: 'word', key: `l${n}`, lemma: `l${n}`, gloss: `m${n}`, example: `1:2:${n}`, dueOn: '2026-01-01' }));
const path = (remainingToday: number, ...ns: number[]) => ({
  data: { pages: [{ remainingToday, stages: [{ count: 50, unlocked: true, completed: false }], items: ns.map((n) => ({ lemma: `l${n}`, example: `1:2:${n}`, verseKey: '1:2', gloss: `m${n}`, state: 'new' })) }] },
  isPending: false, error: null, hasNextPage: false, isFetchingNextPage: false, isFetchNextPageError: false, fetchNextPage: jest.fn(), refetch: jest.fn(),
});
const start = jest.fn();
const answer = jest.fn();
const playWord = jest.fn(async () => undefined);
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

const open = async (learnerId = 'one', onClose = jest.fn(), verses: Record<string, unknown> = { '1:2': verse }) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  for (const [k, v] of Object.entries(verses)) qc.setQueryData(verseByKeyQuery(k).queryKey, v as never);
  const view = await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <QueryClientProvider client={qc}><TodayRound key={learnerId} learnerId={learnerId} onClose={onClose} /></QueryClientProvider>
    </SafeAreaProvider>,
  );
  await act(async () => undefined);
  return view;
};
const round = (id = 'one') => useTodayStore.getState().rounds[id]!;
const step = () => stepsOf(round().words, round().answers)[round().step];
const tap = async (text: string) => { await fireEvent.press(screen.getByText(text)); };
const { localDate } = dates;
const realNow = Date.now.bind(Date);
let later = 0;
/** Next a moment after the screen opened, as a reader taps it; `quick` is the second half of a double tap. */
const next = async (quick = false) => { if (!quick) later += 1000; await fireEvent.press(screen.getByRole('button', { name: copy.quizNext })); };
/** Play on, answering rightly, until a step like this one is open. */
const playTo = async (want: (s: ReturnType<typeof step>) => boolean) => {
  for (let i = 0; i < 30 && !round().finished && !want(step()); i++) {
    const s = step();
    if (s.game === 'find') await tap(`w${s.lemma.slice(1)}`);
    if (s.game === 'catch') await fireEvent.press(screen.getByTestId(`catch-1:2:${s.lemma.slice(1)}`));
    await next();
  }
};

beforeEach(() => {
  jest.clearAllMocks();
  later = 0;
  jest.spyOn(Date, 'now').mockImplementation(() => realNow() + later);
  useTodayStore.setState({ rounds: {}, unsent: {}, landed: {}, held: {} } as never);
  usePlayer.setState({ playWord } as never);
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
  start.mockResolvedValue({});
  answer.mockResolvedValue({});
  (useStartWord as jest.Mock).mockReturnValue({ mutateAsync: start });
  (useAnswerWord as jest.Mock).mockReturnValue({ mutateAsync: answer });
  (useVocabDue as jest.Mock).mockReturnValue({ data: { due: due(1, 2) }, isPending: false, error: null, refetch: jest.fn() });
  (useWordPath as jest.Mock).mockReturnValue(path(0));
});

describe('Find it', () => {
  it('asks for a meaning without giving the answer away', async () => {
    await open();
    expect(step()).toMatchObject({ game: 'find', lemma: 'l1' });
    expect(screen.getByText(copy.todayFindAsk)).toBeTruthy();
    expect(screen.getByText('m1')).toBeTruthy();
    expect(screen.queryByRole('button', { name: copy.quizNext })).toBeNull();
    expect(screen.queryByRole('button', { name: copy.listen })).toBeNull();
    expect(playWord).not.toHaveBeenCalled();
    for (const b of screen.getAllByRole('button')) expect(String(b.props.accessibilityLabel)).not.toMatch(/m\d/);
  });

  it('says what a wrongly tapped word means, and keeps the first answer', async () => {
    await open();
    await tap('w3');
    expect(screen.getByTestId('today-said').props.children).toBe(copy.todayWrong('m3', 'm1'));
    await tap('w1');
    expect(round().answers.l1.correct).toBe(false);
    expect(answer).toHaveBeenCalledTimes(1);
    expect(answer).toHaveBeenCalledWith({ lemma: 'l1', correct: false, requestId: round().answers.l1.requestId, queue: false });
  });

  it('brings a missed word back once, unmarked', async () => {
    await open();
    await tap('w3');
    await next();
    await playTo((s) => s.game === 'find' && !!s.again);
    expect(step()).toMatchObject({ lemma: 'l1', again: true });
    expect(screen.getByText(copy.todayAgain)).toBeTruthy();
    const sent = answer.mock.calls.length;
    await tap('w1');
    expect(answer).toHaveBeenCalledTimes(sent);
    expect(round().answers.l1.correct).toBe(false);
  });
});

describe('Catch it', () => {
  const toCatch = async () => { await open(); await playTo((s) => s.game === 'catch'); };

  it('plays the word and marks nothing', async () => {
    await toCatch();
    const n = (step() as { lemma: string }).lemma.slice(1);
    await waitFor(() => expect(playWord).toHaveBeenLastCalledWith(`a${n}.mp3`));
    const sent = answer.mock.calls.length;
    const before = round().answers;
    await fireEvent.press(screen.getByTestId(`catch-1:2:${n}`));
    expect(screen.getByTestId('today-said').props.children).toBe(copy.todayRight(`m${n}`));
    expect(answer).toHaveBeenCalledTimes(sent);
    expect(round().answers).toEqual(before);
  });

  it('asks by meaning when the learner cannot listen', async () => {
    await toCatch();
    const n = (step() as { lemma: string }).lemma.slice(1);
    expect(screen.queryByText(`m${n}`)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: copy.todayCantListen }));
    expect(screen.getByText(`m${n}`)).toBeTruthy();
  });

  it('never plays over a screen reader, which would read the answer out', async () => {
    (AccessibilityInfo.isScreenReaderEnabled as jest.Mock).mockResolvedValue(true);
    await toCatch();
    const n = (step() as { lemma: string }).lemma.slice(1);
    await waitFor(() => expect(screen.getByText(`m${n}`)).toBeTruthy());
    expect(playWord).not.toHaveBeenCalled();
  });
});

describe('the round', () => {
  it('ends with the words met and no score', async () => {
    const onClose = jest.fn();
    await open('one', onClose);
    await playTo(() => false);
    expect(round().finished).toBe(true);
    expect(screen.getByText(copy.todayEnd)).toBeTruthy();
    expect(screen.getByText('m1')).toBeTruthy();
    expect(screen.queryByText(/%|\d+ (of|\/) \d+/)).toBeNull();
    later += 1000;
    await fireEvent.press(screen.getByRole('button', { name: copy.done }));
    expect(onClose).toHaveBeenCalled();
  });

  it('opens where it was left after the app was closed', async () => {
    const first = await open();
    await tap('w1');
    await next();
    const at = step();
    await first.unmount();
    await open();
    expect(step()).toEqual(at);
    expect(answer).toHaveBeenCalledTimes(1);
  });

  it('moves one step for two quick taps on Next', async () => {
    await open();
    await tap('w1');
    const button = screen.getByRole('button', { name: copy.quizNext });
    await act(async () => { button.props.onClick?.({ stopPropagation() {}, preventDefault() {} }); button.props.onClick?.({ stopPropagation() {}, preventDefault() {} }); });
    expect(round().step).toBe(1);
  });

  it('keeps each Learner’s round apart', async () => {
    const first = await open('one');
    await tap('w1');
    await first.unmount();
    await open('two');
    expect(round('two').answers).toEqual({});
    expect(round('one').answers.l1.correct).toBe(true);
    useTodayStore.getState().forget('one');
    expect(useTodayStore.getState().rounds.one).toBeUndefined();
  });

  it('says so when no words are waiting', async () => {
    (useVocabDue as jest.Mock).mockReturnValue({ data: { due: [] }, isPending: false, error: null, refetch: jest.fn() });
    await open();
    expect(screen.getByText(copy.todayNone)).toBeTruthy();
  });
});

describe('sending', () => {
  it('sends a lost answer again with the same request id', async () => {
    answer.mockRejectedValueOnce(new Error('network'));
    const first = await open();
    await tap('w1');
    expect(round().answers.l1.sent).toBe(false);
    await first.unmount();
    await open();
    await waitFor(() => expect(round().answers.l1.sent).toBe(true));
    expect(answer).toHaveBeenCalledTimes(2);
    expect(answer.mock.calls[1][0].requestId).toBe(answer.mock.calls[0][0].requestId);
  });

  const onlyNew = (remaining: number, ...ns: number[]) => {
    (useVocabDue as jest.Mock).mockReturnValue({ data: { due: [] }, isPending: false, error: null, refetch: jest.fn() });
    (useWordPath as jest.Mock).mockReturnValue(path(remaining, ...ns));
  };
  const limit = () => new ApiError(429, 'new_word_daily_cap_reached', 'limit');

  it('starts a new word before its answer, and keeps one past the daily limit without holding back the rest', async () => {
    onlyNew(5, 4, 5);
    start.mockRejectedValueOnce(limit());
    await open();
    await playTo((s) => s.game === 'pairs');
    await waitFor(() => expect(round().answers.l5.sent).toBe(true));
    expect(round().answers.l4.sent).toBe(false);
    expect(start).toHaveBeenCalledTimes(2);
    expect(answer).toHaveBeenCalledTimes(1);
    expect(start.mock.invocationCallOrder[1]).toBeLessThan(answer.mock.invocationCallOrder[0]);
  });

  it('sends the kept answer later, with the same request id', async () => {
    onlyNew(5, 4);
    start.mockRejectedValueOnce(limit());
    const first = await open();
    await playTo(() => false);
    await waitFor(() => expect(useTodayStore.getState().held.one).toBeTruthy());
    const { requestId } = round().answers.l4;
    await first.unmount();
    const soon = await open();
    expect(start).toHaveBeenCalledTimes(1);
    await soon.unmount();
    later += 25 * 60 * 60 * 1000;
    await open();
    await waitFor(() => expect(answer).toHaveBeenCalledWith({ lemma: 'l4', correct: true, requestId, queue: false }));
    expect(useTodayStore.getState().held.one).toEqual({});
  });

  it('counts new words still to be sent against the day, so two rounds offline stay within the limit', async () => {
    onlyNew(3, 1, 2, 3, 4, 5);
    const left = [1, 2].map((n) => ({ lemma: `l${n}`, location: `1:2:${n}`, isNew: true, correct: true, requestId: `r${n}`, sent: false }));
    useTodayStore.setState({ unsent: { one: left } } as never);
    start.mockRejectedValue(new ApiError(0, 'offline', 'offline'));
    await open();
    expect(round().words.map((w) => w.lemma)).toEqual(['l3']);
  });

  it('deals no more new words on a day the server said the limit is reached', async () => {
    onlyNew(5, 4, 5);
    useTodayStore.setState({ held: { one: { r: Date.now() } } } as never);
    await open();
    expect(screen.getByText(copy.todayNone)).toBeTruthy();
  });
});

describe('what must not go wrong', () => {
  it('keeps an answer the server was too busy to take', async () => {
    answer.mockRejectedValueOnce(new ApiError(429, 'too_many_requests', 'Rate limit exceeded'));
    await open();
    await tap('w1');
    expect(round().answers.l1.sent).toBe(false);
  });

  it('does not ask again a word whose answer from yesterday is still to be sent', async () => {
    answer.mockRejectedValue(new ApiError(500, 'x', 'x'));
    useTodayStore.setState({ rounds: { one: { day: '2026-01-01', words: [{ lemma: 'l1', location: '1:2:1', isNew: false }], answers: { l1: { correct: true, requestId: 'old', sent: false } }, step: 0, finished: false, before: [] } } } as never);
    await open();
    expect(round().day).toBe(localDate());
    expect(round().words.map((w) => w.lemma)).toEqual(['l2']);
  });

  it('sends the answers behind a new word that cannot be started offline', async () => {
    (useWordPath as jest.Mock).mockReturnValue(path(5, 4));
    start.mockRejectedValue(new ApiError(0, 'offline', 'offline'));
    await open();
    await playTo((s) => s.game === 'pairs');
    expect(round().answers.l4.sent).toBe(false);
    expect([round().answers.l1.sent, round().answers.l2.sent]).toEqual([true, true]);
  });

  it('does not skip Pairs on a double tap', async () => {
    await open();
    await playTo((s) => s.game === 'pairs');
    // The screen has just opened under the finger.
    await next(true);
    expect(round().finished).toBe(false);
    await next();
    expect(round().finished).toBe(true);
  });

  it('does not mark a tap on a word that is not drawn yet', async () => {
    jest.spyOn(qcfFont, 'ensureQcfFont').mockReturnValue(new Promise(() => undefined));
    await open('one', jest.fn(), { '1:2': { ...verse, words: verse.words.map((w) => ({ ...w, codeV2: `c${w.id}`, v2Page: 7 })) } });
    const undrawn = within(screen.getByTestId('mushaf-ayah-1:2')).getByText(/w3/, { includeHiddenElements: true });
    expect(StyleSheet.flatten(undrawn.props.style).color).toBe('transparent');
    await fireEvent.press(undrawn);
    expect(round().answers.l1).toBeUndefined();
  });

  it('does not tell the meaning of a word it has still to ask', async () => {
    await open();
    await tap('w2');
    expect(screen.getByTestId('today-said').props.children).toBe(copy.todayLit('m1'));
  });

  it('agrees on the day with a Words page left open past midnight', async () => {
    let day = '2026-12-23';
    const spy = jest.spyOn(dates, 'localDate').mockImplementation(() => day);
    const real = useTodayStore.getState().deal;
    const deal = jest.fn(real);
    useTodayStore.setState({ deal } as never);
    const Home = () => <Text>{useTodayRound('one').phase}</Text>;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    qc.setQueryData(verseByKeyQuery('1:2').queryKey, verse as never);
    const tree = (playing: boolean) => (
      <SafeAreaProvider initialMetrics={metrics}>
        <QueryClientProvider client={qc}><Home />{playing ? <TodayRound learnerId="one" onClose={jest.fn()} /> : null}</QueryClientProvider>
      </SafeAreaProvider>
    );
    const view = await render(tree(false));
    await act(async () => undefined);
    day = '2026-12-24';
    await view.rerender(tree(true));
    await act(async () => undefined);
    expect(deal.mock.calls.length).toBeLessThanOrEqual(2);
    expect(round().day).toBe('2026-12-24');
    useTodayStore.setState({ deal: real } as never);
    spy.mockRestore();
  });

  it('opens although the saved round was cut short', async () => {
    await AsyncStorage.setItem('jariya.todayWords', '{"state":{"rounds":');
    await useTodayStore.persist.rehydrate();
    expect(useTodayStore.persist.hasHydrated()).toBe(true);
    await open();
    expect(step()).toMatchObject({ game: 'find', lemma: 'l1' });
  });
});

describe('an ayah of one word', () => {
  const lone = { ...verse, words: [word(1)], textUthmani: 'w1' };
  const other = { ...verse, id: 2, verseKey: '1:3', verseNumber: 3, words: [{ ...word(2), location: '1:3:2' }], textUthmani: 'w2' };
  const two = () => (useVocabDue as jest.Mock).mockReturnValue({ data: { due: [...due(1), { ...due(2)[0], example: '1:3:2' }] }, isPending: false, error: null, refetch: jest.fn() });

  it('is asked beside the round’s other words, and marked', async () => {
    two();
    await open('one', jest.fn(), { '1:2': lone, '1:3': other });
    expect(step()).toMatchObject({ game: 'find', lemma: 'l1' });
    expect(screen.getByText('m1')).toBeTruthy();
    expect(screen.getAllByTestId(/^catch-/)).toHaveLength(2);
    expect(playWord).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('catch-1:3:2'));
    expect(round().answers.l1.correct).toBe(false);
    // The other word is still to be asked, so its meaning is not told.
    expect(screen.getByTestId('today-said').props.children).toBe(copy.todayLit('m1'));
  });

  it('is not marked when there is nothing to choose from', async () => {
    (useVocabDue as jest.Mock).mockReturnValue({ data: { due: due(1) }, isPending: false, error: null, refetch: jest.fn() });
    await open('one', jest.fn(), { '1:2': lone });
    expect(screen.getByText(copy.todayNoWord)).toBeTruthy();
    await next();
    expect(round().finished).toBe(true);
    expect(round().answers).toEqual({});
  });
});

/** A round finished earlier, its word missed, as it is saved on the phone. */
const finishedRound = (day: string, sent = true) => ({ one: { day, words: [{ lemma: 'l1', location: '1:2:1', isNew: false }], answers: { l1: { correct: false, requestId: 'old', sent } }, step: 1, finished: true, before: [] } });
const dueNow = (list: unknown[], dataUpdatedAt = realNow()) =>
  (useVocabDue as jest.Mock).mockReturnValue({ data: { due: list }, dataUpdatedAt, isPending: false, error: null, refetch: jest.fn() });

describe('one place decides whether an answer has landed', () => {
  it('keeps an offline answer itself, and does not deal its word again the next day', async () => {
    answer.mockRejectedValue(new ApiError(0, 'offline', 'offline'));
    useTodayStore.setState({ rounds: finishedRound('2026-01-01', false), unsent: {}, landed: {} } as never);
    dueNow(due(1, 2));
    await open();
    expect(answer).toHaveBeenCalledWith({ lemma: 'l1', correct: false, requestId: 'old', queue: false });
    expect(useTodayStore.getState().unsent.one?.map((a) => a.requestId)).toEqual(['old']);
    expect(round().words.map((w) => w.lemma)).toEqual(['l2']);
  });

  it('is not held up by one answer the server keeps failing on', async () => {
    answer.mockImplementation(async ({ lemma }: { lemma: string }) => { if (lemma === 'l1') throw new ApiError(500, 'x', 'x'); return {}; });
    await open();
    await playTo((s) => s.game === 'pairs');
    expect([round().answers.l1.sent, round().answers.l2.sent]).toEqual([false, true]);
  });

  it('does not hide a word whose answer was stamped by a clock set far ahead', async () => {
    const now = realNow();
    useTodayStore.setState({ rounds: finishedRound('2026-01-01'), unsent: {}, landed: { one: { l1: now + 30 * 86_400_000 } } } as never);
    dueNow(due(1, 2), now);
    await open();
    expect(round().words.map((w) => w.lemma)).toContain('l1');
  });
});

describe('buttons and the day', () => {
  it('does not start another round on a double tap at the end', async () => {
    (useWordPath as jest.Mock).mockReturnValue(path(5, 3, 4));
    await open();
    const first = round().words.map((w) => w.lemma);
    (useWordPath as jest.Mock).mockReturnValue(path(5, 5));
    await playTo((s) => s.game === 'pairs');
    await next();
    const again = () => fireEvent.press(screen.getByRole('button', { name: copy.todayMore }));
    await again();
    expect([round().finished, round().words.map((w) => w.lemma)]).toEqual([true, first]);
    later += 1000;
    await again();
    expect(round().finished).toBe(false);
  });

  it('keeps Next working when the phone’s clock is set back', async () => {
    await open();
    await playTo((s) => s.game === 'pairs');
    later -= 3_600_000;
    await next(true);
    expect(round().finished).toBe(true);
  });

  it('shows the words ahead right to left in every language, hidden from a screen reader', async () => {
    jest.mocked(useVocabDue).mockReturnValue({ data: { due: due(1, 2) }, isPending: false, refetch: jest.fn() } as never);
    const Page = () => <PlayToday today={useTodayRound('one')} />;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    qc.setQueryData(verseByKeyQuery('1:2').queryKey, verse as never);
    await render(<QueryClientProvider client={qc}><Page /></QueryClientProvider>);
    const tiles = screen.getByTestId('words-ahead', { includeHiddenElements: true });
    expect(StyleSheet.flatten(tiles.props.style).flexDirection).toBe('row-reverse');
    expect(screen.queryByTestId('words-ahead')).toBeNull();
  });

  it('offers a new day’s words on a Words page left open overnight', async () => {
    let day = '2026-12-23';
    const spy = jest.spyOn(dates, 'localDate').mockImplementation(() => day);
    useTodayStore.setState({ rounds: finishedRound(day), unsent: {}, landed: { one: { l1: realNow() } } } as never);
    dueNow([]);
    const Page = () => <PlayToday today={useTodayRound('one')} />;
    const qc = new QueryClient();
    const tree = () => <QueryClientProvider client={qc}><Page /></QueryClientProvider>;
    const view = await render(tree());
    expect(screen.queryByRole('button')).toBeNull();
    day = '2026-12-24';
    dueNow(due(1), realNow() + 9 * 3_600_000);
    await view.rerender(tree());
    await fireEvent.press(screen.getByRole('button', { name: copy.todayPlay }));
    expect([round().day, round().finished, round().words.map((w) => w.lemma)]).toEqual([day, false, ['l1']]);
    spy.mockRestore();
  });
});
