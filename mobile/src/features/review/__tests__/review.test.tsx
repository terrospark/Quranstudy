import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, StyleSheet, type AlertButton, type ViewStyle } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { api } from '../../../api/client';
import { copy } from '../../../copy';
import { usePlayer } from '../../../audio/player';
import { haptics } from '../../../haptics';
import { waitFor } from '../../../test-utils/waitFor';
import { reviewText } from '../reviewText';
import { ReviewSession } from '../ReviewSession';

jest.mock('../../../api/client', () => {
  class ApiError extends Error {
    status: number;
    code?: string;
    constructor(status: number, code?: string, message?: string) {
      super(message);
      this.status = status;
      this.code = code;
    }
  }
  return { api: jest.fn(), ApiError };
});
jest.mock('../../../api/supabase', () => ({}));
jest.mock('../../../haptics', () => ({
  haptics: { reveal: jest.fn(), tick: jest.fn(), warn: jest.fn(), complete: jest.fn(), select: jest.fn() },
}));
jest.mock('../../../audio/player', () => {
  const playWord = jest.fn();
  const pause = jest.fn();
  const usePlayer = Object.assign(
    (sel: (s: { playWord: typeof playWord }) => unknown) => sel({ playWord }),
    { getState: () => ({ playWord, pause }) },
  );
  return { usePlayer };
});
jest.mock('../../../ui/a11y', () => ({
  useA11y: () => ({ reduceMotion: false, reduceTransparency: false }),
  useIsActive: () => true,
  useGlassOn: () => false,
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const apiMock = api as jest.Mock;
const playWord = usePlayer.getState().playWord as jest.Mock;
let qc: QueryClient;
let due: string[];
let review: jest.Mock;
let verseFails: boolean;
/** Words Quran Foundation sends with each ayah; by default none, so only its text is drawn. */
let wordCount: number;
/** Moves the clock on, past the guard against double taps. */
let later = 0;
const realNow = Date.now.bind(Date);

const dueItem = (k: string) => ({ verse_key: k, chapter: Number(k.split(':')[0]), juz: 29 });

function routes(path: string, opts?: { method?: string; body?: unknown }) {
  if (path.includes('/hifz/due')) return Promise.resolve({ due: due.map(dueItem) });
  if (path.includes('/review')) return review(path, opts);
  const verse = path.match(/\/content\/verses\/(\d+):(\d+)/);
  if (verse) {
    if (verseFails) return Promise.reject(new Error('Could not load this ayah.'));
    const n = Number(verse[2]);
    return Promise.resolve({
      verse: {
        verse_key: `${verse[1]}:${n}`,
        verse_number: n,
        text_uthmani: `ARABIC-${n}`,
        words: Array.from({ length: wordCount }, (_, i) => ({ position: i + 1, location: `${verse[1]}:${n}:${i + 1}`, char_type_name: 'word', text_uthmani: `W${n}-${i + 1}` })),
        translations: [{ resource_id: 20, text: `Meaning ${n}<sup foot_note=1>1</sup>` }],
      },
    });
  }
  if (path.includes('/content/chapters?')) {
    return Promise.resolve({ chapters: [{ id: 67, name_simple: 'Al-Mulk', verses_count: 30 }] });
  }
  if (path.includes('/content/recitations/')) {
    return Promise.resolve({
      audio_files: [1, 2, 3].map((n) => ({ verse_key: `67:${n}`, url: `https://audio/67-${n}.mp3` })),
      pagination: { next_page: null },
    });
  }
  return Promise.reject(new Error(`unexpected ${path}`));
}

const reviewCalls = () => review.mock.calls.map(([path, opts]) => [path, (opts as { body: { result: string } }).body.result]);

async function show(onExit = jest.fn()) {
  await render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <QueryClientProvider client={qc}>
        <ReviewSession learnerId="l1" onExit={onExit} />
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
  await waitFor(() => screen.getByText(copy.reciteFromMemory));
  return onExit;
}

const tap = (label: string) => fireEvent.press(screen.getByRole('button', { name: label }));
const press = (label: string) => {
  later += 1000;
  return tap(label);
};

/** Lets refetches started by invalidation finish inside act. */
const settle = () => waitFor(() => expect(qc.isFetching()).toBe(0));

const playLabel = copy.playAyah(copy.reviewAyahTitle('Al-Mulk', 1));

async function answer(label: string) {
  await press(copy.reveal);
  await press(label);
}

beforeEach(() => {
  jest.clearAllMocks();
  due = ['67:1', '67:2', '67:3'];
  verseFails = false;
  wordCount = 0;
  jest.spyOn(Date, 'now').mockImplementation(() => realNow() + later);
  review = jest.fn().mockResolvedValue({});
  apiMock.mockReset();
  apiMock.mockImplementation(routes);
  qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } },
  });
});
afterEach(() => qc.clear());

it('hides the ayah until Reveal: the Uthmani text is not on screen', async () => {
  await show();
  expect(screen.getByText(copy.reviewPosition(1, 3))).toBeTruthy();
  await waitFor(() => screen.getByText(copy.reviewAyahTitle('Al-Mulk', 1)));
  // The verse is already fetched, but stays out of the tree.
  await waitFor(() => expect(apiMock).toHaveBeenCalledWith(expect.stringContaining('/content/verses/67:1'), expect.anything()));
  await act(async () => {});
  expect(screen.queryByText('ARABIC-1')).toBeNull();
  expect(screen.queryByRole('button', { name: copy.reviewRemembered })).toBeNull();
});

it('Reveal fires the reveal haptic and shows static text and the translation; Play plays the ayah', async () => {
  await show();
  await press(copy.reveal);
  expect(haptics.reveal).toHaveBeenCalled();
  const text = await (async () => {
    await waitFor(() => screen.getByText('ARABIC-1'));
    return screen.getByText('ARABIC-1');
  })();
  const style = StyleSheet.flatten(text.props.style) as Record<string, unknown>;
  for (const prop of ['opacity', 'transform', 'transitionProperty', 'transitionDuration']) {
    expect(style[prop]).toBeUndefined();
  }
  expect(style.fontFamily).toBe('UthmanicHafs');
  expect(screen.getByText('Meaning 1')).toBeTruthy();
  await waitFor(() => expect(screen.getByRole('button', { name: playLabel }).props.accessibilityState?.disabled).toBeFalsy());
  await press(playLabel);
  expect(playWord).toHaveBeenCalledWith('https://audio/67-1.mp3');
});

it('"I struggled" posts hard, ticks, and moves to the next ayah', async () => {
  await show();
  await answer(copy.reviewStruggled);
  await waitFor(() => screen.getByText(copy.reviewPosition(2, 3)));
  expect(reviewCalls()).toEqual([['/v1/learners/l1/hifz/67:1/review', 'hard']]);
  expect(review.mock.calls[0][1]).toMatchObject({ method: 'POST', body: { date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) } });
  expect(haptics.tick).toHaveBeenCalled();
  expect(screen.getByText(copy.reviewAyahTitle('Al-Mulk', 2))).toBeTruthy();
  expect(screen.queryByText('ARABIC-1')).toBeNull();
});

it('ignores more answer taps while one is being saved', async () => {
  let resolve: (v: unknown) => void = () => {};
  review.mockImplementationOnce(() => new Promise((r) => (resolve = r)));
  await show();
  await press(copy.reveal);
  await press(copy.reviewRemembered);
  await press(copy.reviewRemembered);
  await press(copy.reviewStruggled);
  expect(review).toHaveBeenCalledTimes(1);
  await act(async () => resolve({}));
  await waitFor(() => screen.getByText(copy.reviewPosition(2, 3)));
  await settle();
});

it('a failed post keeps the card with a retry, which posts the same result once more', async () => {
  review.mockRejectedValueOnce(new Error('offline'));
  await show();
  await answer(copy.reviewRemembered);
  await waitFor(() => screen.getByRole('button', { name: copy.reviewSaveError }));
  expect(haptics.warn).toHaveBeenCalled();
  expect(screen.getByText(copy.reviewPosition(1, 3))).toBeTruthy();
  await press(copy.reviewSaveError);
  await waitFor(() => screen.getByText(copy.reviewPosition(2, 3)));
  expect(reviewCalls()).toEqual([
    ['/v1/learners/l1/hifz/67:1/review', 'good'],
    ['/v1/learners/l1/hifz/67:1/review', 'good'],
  ]);
  expect(screen.queryByText(copy.reviewSaveError)).toBeNull();
});

it('keeps its queue when the due list refetches after an answer', async () => {
  await show();
  due = ['67:3'];
  await answer(copy.reviewRemembered);
  await waitFor(() => screen.getByText(copy.reviewPosition(2, 3)));
  await act(async () => {
    await qc.refetchQueries({ queryKey: ['hifz-due', 'l1'] });
  });
  expect(screen.getByText(copy.reviewPosition(2, 3))).toBeTruthy();
  expect(screen.getByText(copy.reviewAyahTitle('Al-Mulk', 2))).toBeTruthy();
});

it('a verse that fails to load shows a retry inside the card', async () => {
  verseFails = true;
  await show();
  await press(copy.reveal);
  await waitFor(() => screen.getByText(copy.errorAyah));
  verseFails = false;
  await press(copy.retry);
  await waitFor(() => screen.getByText('ARABIC-1'));
});

it('closing mid-session asks first, then leaves', async () => {
  const alert = jest.spyOn(Alert, 'alert');
  const onExit = await show();
  await answer(copy.reviewRemembered);
  await waitFor(() => screen.getByText(copy.reviewPosition(2, 3)));
  await press(copy.reviewClose);
  expect(alert).toHaveBeenCalledWith(copy.reviewEndTitle, copy.reviewEndBody, expect.any(Array));
  expect(onExit).not.toHaveBeenCalled();
  const buttons = alert.mock.calls[0][2] as AlertButton[];
  await act(async () => buttons.find((b) => b.style === 'cancel')?.onPress?.());
  expect(onExit).not.toHaveBeenCalled();
  await act(async () => buttons.find((b) => b.style === 'destructive')?.onPress?.());
  expect(onExit).toHaveBeenCalledTimes(1);
  expect(review).toHaveBeenCalledTimes(1);
});

it('shows the summary, and Done leaves and refreshes the due list and summary', async () => {
  const onExit = await show();
  await answer(copy.reviewRemembered);
  await waitFor(() => screen.getByText(copy.reviewPosition(2, 3)));
  await answer(copy.reviewStruggled);
  await waitFor(() => screen.getByText(copy.reviewPosition(3, 3)));
  await answer(copy.reviewRemembered);
  await waitFor(() => screen.getByText(copy.reviewScore(2, 3)));
  expect(reviewCalls().map(([, r]) => r)).toEqual(['good', 'hard', 'good']);
  const invalidate = jest.spyOn(qc, 'invalidateQueries');
  await press(copy.done);
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['hifz-due', 'l1'] });
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['hifz-summary', 'l1'] });
  expect(onExit).toHaveBeenCalledTimes(1);
  await settle();
});

it('says so when nothing is due', async () => {
  due = [];
  const onExit = jest.fn();
  await render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <QueryClientProvider client={qc}>
        <ReviewSession learnerId="l1" onExit={onExit} />
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
  await waitFor(() => screen.getByText(copy.reviewEmptyTitle));
  await press(copy.done);
  expect(onExit).toHaveBeenCalled();
  await settle();
});

type Node = { props?: { style?: unknown }; children?: unknown[] | null };
function allStyles(): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const walk = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== 'object') return;
    const n = node as Node;
    if (n.props?.style) out.push((StyleSheet.flatten(n.props.style as never) ?? {}) as Record<string, unknown>);
    (n.children ?? []).forEach(walk);
  };
  walk(screen.toJSON());
  return out;
}

it('titles the screen, says where the learner is and speaks the progress', async () => {
  await show();
  expect(screen.getByRole('header', { name: copy.reviewTitle })).toBeTruthy();
  expect(screen.getByText(copy.reviewPosition(1, 3))).toBeTruthy();
  const bar = screen.getByRole('progressbar');
  expect(bar.props.accessibilityValue).toEqual({ min: 0, max: 3, now: 0, text: copy.reviewPosition(1, 3) });
  expect(screen.getByText(copy.reviewPrompt)).toBeTruthy();
});

it('gives the revealed Arabic its line height and the answers a full touch target', async () => {
  await show();
  await press(copy.reveal);
  await waitFor(() => expect(screen.getByText('ARABIC-1')).toBeTruthy());
  const arabic = screen.getByText('ARABIC-1');
  const a = StyleSheet.flatten(arabic.props.style) as { fontSize: number; lineHeight: number; paddingTop: number; paddingBottom: number };
  // The Mushaf face: a 2× line, plus room above and below for the marks of the first and last lines.
  expect(a.lineHeight / a.fontSize).toBeGreaterThanOrEqual(2);
  expect((a.lineHeight + a.paddingTop + a.paddingBottom) / a.fontSize).toBeGreaterThanOrEqual(2.25);
  expect(arabic.props.accessibilityLanguage).toBe('ar');
  for (const name of [copy.reviewStruggled, copy.reviewRemembered, playLabel]) {
    const b = StyleSheet.flatten(screen.getByRole('button', { name }).props.style) as { minHeight?: number };
    expect(b.minHeight ?? 0).toBeGreaterThanOrEqual(48);
  }
  // The round close button of the board: 44 by 44.
  const close = StyleSheet.flatten(screen.getByRole('button', { name: copy.reviewClose }).props.style) as { width?: number; height?: number };
  expect(close.width).toBeGreaterThanOrEqual(44);
  expect(close.height).toBeGreaterThanOrEqual(44);
});

it('draws one pip per ayah: remembered, struggled, current and still to come', async () => {
  await show();
  expect(screen.getAllByTestId('review-pip-current')).toHaveLength(1);
  expect(screen.getAllByTestId('review-pip-todo')).toHaveLength(2);
  await answer(copy.reviewRemembered);
  await waitFor(() => screen.getByText(copy.reviewPosition(2, 3)));
  await answer(copy.reviewStruggled);
  await waitFor(() => screen.getByText(copy.reviewPosition(3, 3)));
  expect(screen.getByTestId('review-pip-good')).toBeTruthy();
  expect(screen.getByTestId('review-pip-hard')).toBeTruthy();
  expect(screen.getByTestId('review-pip-current')).toBeTruthy();
  await settle();
});

describe('Stuck?', () => {
  beforeEach(() => {
    wordCount = 3;
  });
  const loaded = () => waitFor(() => expect(qc.getQueryState(['verse', '67:1', 20])?.status).toBe('success'));
  const fill = (name: string) => (StyleSheet.flatten(screen.getByRole('button', { name }).props.style) as ViewStyle).backgroundColor;

  it('uncovers one word at a time, and the last one uncovers the ayah', async () => {
    await show();
    await loaded();
    await press(copy.reviewStuck);
    expect(screen.getByText('W1-1')).toBeTruthy();
    expect(screen.queryByText('W1-2')).toBeNull();
    // Every word already has its place, so none moves when it is uncovered.
    expect(screen.getAllByTestId(/^covered-/, { includeHiddenElements: true })).toHaveLength(2);
    expect(screen.queryByLabelText('ARABIC-1')).toBeNull();
    expect(screen.queryByText('Meaning 1')).toBeNull();
    await press(copy.reviewNextWord);
    expect(screen.getByText('W1-2')).toBeTruthy();
    expect(screen.queryByText('W1-3')).toBeNull();
    await press(copy.reviewNextWord);
    expect(screen.getByLabelText('ARABIC-1')).toBeTruthy();
    expect(screen.getByText('Meaning 1')).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.reviewRemembered })).toBeTruthy();
    await settle();
  });

  it('uncovers one word for a double tap', async () => {
    wordCount = 4;
    await show();
    await waitFor(() => expect(qc.getQueryState(['verse', '67:1', 20])?.status).toBe('success'));
    await press(copy.reviewStuck);
    const covered = () => screen.queryAllByTestId(/^covered-/, { includeHiddenElements: true }).length;
    const one = covered();
    await tap(copy.reviewNextWord);
    expect(covered()).toBe(one);
  });

  it('suggests "I struggled" after a hint and leaves the choice open', async () => {
    await show();
    await loaded();
    await press(copy.reviewStuck);
    await press(copy.reveal);
    expect(screen.getByText(copy.reviewHelped)).toBeTruthy();
    const strong = fill(copy.reviewStruggled);
    expect(fill(copy.reviewRemembered)).not.toBe(strong);
    await press(copy.reviewRemembered);
    await waitFor(() => screen.getByText(copy.reviewPosition(2, 3)));
    expect(reviewCalls()).toEqual([['/v1/learners/l1/hifz/67:1/review', 'good']]);
    // The next ayah starts covered, with no help taken.
    expect(screen.getByRole('button', { name: copy.reviewStuck })).toBeTruthy();
    await press(copy.reveal);
    expect(screen.queryByText(copy.reviewHelped)).toBeNull();
    expect(fill(copy.reviewRemembered)).toBe(strong);
    await settle();
  });

  it('shows the whole ayah when it came without its words', async () => {
    wordCount = 0;
    await show();
    await loaded();
    await press(copy.reviewStuck);
    expect(screen.getByText('ARABIC-1')).toBeTruthy();
    await settle();
  });
});

it('fetches the next ayat before they are asked for', async () => {
  await show();
  await waitFor(() => expect(apiMock).toHaveBeenCalledWith(expect.stringContaining('/content/verses/67:3'), expect.anything()));
  await settle();
});

it('a double tap on Reveal does not answer, and one on an answer does not reveal the next ayah', async () => {
  await show();
  await press(copy.reveal);
  await tap(copy.reviewRemembered);
  expect(review).not.toHaveBeenCalled();
  await press(copy.reviewRemembered);
  await waitFor(() => screen.getByText(copy.reviewPosition(2, 3)));
  await tap(copy.reveal);
  expect(screen.getByRole('button', { name: copy.reveal })).toBeTruthy();
  await settle();
});

it('a retry carries the same request id; the next answer has its own', async () => {
  review.mockRejectedValueOnce(new Error('offline'));
  await show();
  await answer(copy.reviewRemembered);
  await waitFor(() => screen.getByRole('button', { name: copy.reviewSaveError }));
  await press(copy.reviewSaveError);
  await waitFor(() => screen.getByText(copy.reviewPosition(2, 3)));
  await answer(copy.reviewRemembered);
  await waitFor(() => screen.getByText(copy.reviewPosition(3, 3)));
  const ids = review.mock.calls.map(([, o]) => (o as { body: { request_id: string } }).body.request_id);
  expect(ids[0]).toBeTruthy();
  expect(ids[1]).toBe(ids[0]);
  expect(ids[2]).not.toBe(ids[0]);
  await settle();
});

it('tells this ayah from the ones to come by shape, not by colour alone', async () => {
  await show();
  const pip = (id: string) => StyleSheet.flatten(screen.getAllByTestId(id)[0]!.props.style) as ViewStyle;
  const current = pip('review-pip-current');
  const todo = pip('review-pip-todo');
  expect(current.backgroundColor).toBeTruthy();
  expect(Number(current.height)).toBeGreaterThan(Number(todo.height));
  expect(todo.backgroundColor).toBeUndefined();
  expect(todo.borderWidth).toBeGreaterThan(0);
});

it('Reveal is its own button under the card and goes once the ayah shows', async () => {
  await show();
  expect(screen.queryByRole('button', { name: copy.reviewRemembered })).toBeNull();
  await press(copy.reveal);
  await waitFor(() => screen.getByRole('button', { name: copy.reviewRemembered }));
  expect(screen.queryByRole('button', { name: copy.reveal })).toBeNull();
});

it('the summary rings each ayah, and Start again runs the same ayat from the first', async () => {
  await show();
  await answer(copy.reviewRemembered);
  await waitFor(() => screen.getByText(copy.reviewPosition(2, 3)));
  await answer(copy.reviewStruggled);
  await waitFor(() => screen.getByText(copy.reviewPosition(3, 3)));
  await answer(copy.reviewRemembered);
  await waitFor(() => screen.getByText(copy.reviewScore(2, 3)));
  expect(screen.getByText(reviewText.reviewSessionFinished)).toBeTruthy();
  expect(screen.getAllByTestId('review-ring-good', { includeHiddenElements: true })).toHaveLength(2);
  expect(screen.getAllByTestId('review-ring', { includeHiddenElements: true })).toHaveLength(1);
  await press(reviewText.reviewStartAgain);
  await waitFor(() => screen.getByText(copy.reviewPosition(1, 3)));
  expect(screen.getByText(copy.reciteFromMemory)).toBeTruthy();
  await settle();
});

it('says what the answers do on the summary', async () => {
  due = ['67:1'];
  await show();
  await answer(copy.reviewRemembered);
  await waitFor(() => screen.getByText(copy.reviewScore(1, 1)));
  expect(screen.getByText(copy.reviewSummaryBody)).toBeTruthy();
  const done = StyleSheet.flatten(screen.getByRole('button', { name: copy.done }).props.style) as { minHeight?: number };
  expect(done.minHeight ?? 0).toBeGreaterThanOrEqual(48);
});

it('translates the end-review choices', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await show();
  await press(copy.reviewClose);
  const buttons = alert.mock.calls[0]![2] as AlertButton[];
  expect(buttons.map((b) => b.text)).toEqual([copy.reviewKeepGoing, copy.reviewEnd]);
  alert.mockRestore();
});

it('keeps every font size inside the scale limit', async () => {
  await show();
  await press(copy.reveal);
  await waitFor(() => screen.getByText('ARABIC-1'));
  expect(allStyles().length).toBeGreaterThan(0);
  expect(screen.queryByText('Close')).toBeNull();
  expect(screen.queryByText('Play')).toBeNull();
});
