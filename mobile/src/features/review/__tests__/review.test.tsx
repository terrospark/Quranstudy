import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, StyleSheet, type AlertButton } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { api } from '../../../api/client';
import { copy } from '../../../copy';
import { usePlayer } from '../../../audio/player';
import { haptics } from '../../../haptics';
import { waitFor } from '../../../test-utils/waitFor';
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
  await waitFor(() => screen.getByText('Recite from memory'));
  return onExit;
}

const press = (label: string) => fireEvent.press(screen.getByRole('button', { name: label }));

/** Lets refetches started by invalidation finish inside act. */
const settle = () => waitFor(() => expect(qc.isFetching()).toBe(0));

async function answer(label: 'I remembered' | 'I struggled') {
  await press('Reveal');
  await press(label);
}

beforeEach(() => {
  jest.clearAllMocks();
  due = ['67:1', '67:2', '67:3'];
  verseFails = false;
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
  expect(screen.getByText('1 of 3')).toBeTruthy();
  await waitFor(() => screen.getByText('Al-Mulk · Ayah 1'));
  // The verse is already fetched, but stays out of the tree.
  await waitFor(() => expect(apiMock).toHaveBeenCalledWith(expect.stringContaining('/content/verses/67:1'), expect.anything()));
  await act(async () => {});
  expect(screen.queryByText('ARABIC-1')).toBeNull();
  expect(screen.queryByRole('button', { name: 'I remembered' })).toBeNull();
});

it('Reveal fires the reveal haptic and shows static text and the translation; Play plays the ayah', async () => {
  await show();
  await press('Reveal');
  expect(haptics.reveal).toHaveBeenCalled();
  const text = await (async () => {
    await waitFor(() => screen.getByText('ARABIC-1'));
    return screen.getByText('ARABIC-1');
  })();
  const style = StyleSheet.flatten(text.props.style) as Record<string, unknown>;
  for (const prop of ['opacity', 'transform', 'transitionProperty', 'transitionDuration']) {
    expect(style[prop]).toBeUndefined();
  }
  expect(style.fontFamily).toBe('AmiriQuran');
  expect(screen.getByText('Meaning 1')).toBeTruthy();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Play' }).props.accessibilityState?.disabled).toBeFalsy());
  await press('Play');
  expect(playWord).toHaveBeenCalledWith('https://audio/67-1.mp3');
});

it('"I struggled" posts hard, ticks, and moves to the next ayah', async () => {
  await show();
  await answer('I struggled');
  await waitFor(() => screen.getByText('2 of 3'));
  expect(reviewCalls()).toEqual([['/v1/learners/l1/hifz/67:1/review', 'hard']]);
  expect(review.mock.calls[0][1]).toMatchObject({ method: 'POST', body: { date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) } });
  expect(haptics.tick).toHaveBeenCalled();
  expect(screen.getByText('Al-Mulk · Ayah 2')).toBeTruthy();
  expect(screen.queryByText('ARABIC-1')).toBeNull();
});

it('ignores more answer taps while one is being saved', async () => {
  let resolve: (v: unknown) => void = () => {};
  review.mockImplementationOnce(() => new Promise((r) => (resolve = r)));
  await show();
  await press('Reveal');
  await press('I remembered');
  await press('I remembered');
  await press('I struggled');
  expect(review).toHaveBeenCalledTimes(1);
  await act(async () => resolve({}));
  await waitFor(() => screen.getByText('2 of 3'));
  await settle();
});

it('a failed post keeps the card with a retry, which posts the same result once more', async () => {
  review.mockRejectedValueOnce(new Error('offline'));
  await show();
  await answer('I remembered');
  await waitFor(() => screen.getByRole('button', { name: "Couldn't save. Try again" }));
  expect(haptics.warn).toHaveBeenCalled();
  expect(screen.getByText('1 of 3')).toBeTruthy();
  await press("Couldn't save. Try again");
  await waitFor(() => screen.getByText('2 of 3'));
  expect(reviewCalls()).toEqual([
    ['/v1/learners/l1/hifz/67:1/review', 'good'],
    ['/v1/learners/l1/hifz/67:1/review', 'good'],
  ]);
  expect(screen.queryByText("Couldn't save. Try again")).toBeNull();
});

it('keeps its queue when the due list refetches after an answer', async () => {
  await show();
  due = ['67:3'];
  await answer('I remembered');
  await waitFor(() => screen.getByText('2 of 3'));
  await act(async () => {
    await qc.refetchQueries({ queryKey: ['hifz-due', 'l1'] });
  });
  expect(screen.getByText('2 of 3')).toBeTruthy();
  expect(screen.getByText('Al-Mulk · Ayah 2')).toBeTruthy();
});

it('a verse that fails to load shows a retry inside the card', async () => {
  verseFails = true;
  await show();
  await press('Reveal');
  await waitFor(() => screen.getByText(copy.errorAyah));
  verseFails = false;
  await press('Try again');
  await waitFor(() => screen.getByText('ARABIC-1'));
});

it('closing mid-session asks first, then leaves', async () => {
  const alert = jest.spyOn(Alert, 'alert');
  const onExit = await show();
  await answer('I remembered');
  await waitFor(() => screen.getByText('2 of 3'));
  await press('Close review');
  expect(alert).toHaveBeenCalledWith('End review?', 'Your answers so far are saved.', expect.any(Array));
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
  await answer('I remembered');
  await waitFor(() => screen.getByText('2 of 3'));
  await answer('I struggled');
  await waitFor(() => screen.getByText('3 of 3'));
  await answer('I remembered');
  await waitFor(() => screen.getByText('You remembered 2 of 3'));
  expect(reviewCalls().map(([, r]) => r)).toEqual(['good', 'hard', 'good']);
  const invalidate = jest.spyOn(qc, 'invalidateQueries');
  await press('Done');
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
  await waitFor(() => screen.getByText('Nothing to review today'));
  await press('Done');
  expect(onExit).toHaveBeenCalled();
  await settle();
});
