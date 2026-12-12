import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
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
import { copy } from '../../../copy';
import { isolateArabic } from '../MixedText';
import { haptics } from '../../../haptics';
import { GrammarDrill } from '../GrammarDrill';
import { GrammarHome } from '../GrammarHome';
import { bareLetters } from '../harakat';
import { DEFAULT_STUDY, useStudyPrefs } from '../../settings/studyPrefs';
import { GrammarTopicScreen } from '../GrammarTopicScreen';
import { useVisits } from '../visitStore';

// Grading is once per item per day on this phone; each test starts with none graded.
beforeEach(() => useVisits.setState({ graded: {}, pinned: {} }));

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn() } }));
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
jest.mock('../../../ui/a11y', () => ({
  ...jest.requireActual('../../../ui/a11y'),
  useA11y: () => ({ reduceMotion: true, reduceTransparency: false }),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const invented = { kind: 'invented' } as const;
const topic = (id: string, order: number, level: GrammarTopic['level'] = 'beginner'): GrammarTopic => ({
  id, level, order, title: `Topic ${id}`, arabicTerm: 'الاِسْم', transliteration: `al-${id}`, rule: `Rule of ${id}`,
  examples: [{ arabic: 'كِتَابٌ', english: 'a book' }, { arabic: 'قَلَمٌ', english: 'a pen' }],
});
const mc: GrammarItem = {
  id: 'mc1', topic: 't1', type: 'multiple_choice', prompt: 'What is كِتَابٌ?', explanation: 'It names a thing.',
  source: invented, arabic: 'كِتَابٌ', options: ['noun', 'verb', 'particle'], answer: 0,
};
const ending: GrammarItem = {
  id: 'ce1', topic: 't1', type: 'choose_ending', prompt: 'Choose the ending', explanation: 'Subject is marfu.',
  source: { kind: 'quran', chapter: 1, verse: 2 }, arabic: 'الْحَمْدُ ____ رَبِّ', options: ['لِلَّهِ', 'لِلَّهَ'], answer: 0,
};
const root: GrammarItem = {
  id: 'fr1', topic: 't1', type: 'find_root', prompt: 'Find the root', explanation: 'ك ت ب means writing.',
  source: invented, word: 'مَكْتُوبٌ', options: ['ك ت ب', 'ك ب ت'], answer: 0,
};
const tap: GrammarItem = {
  id: 'tap1', topic: 't1', type: 'tap_word', prompt: 'Tap the verb', explanation: 'ذَهَبَ is the verb.',
  source: invented, words: ['ذَهَبَ', 'الْوَلَدُ', 'إِلَى'], answer: 0,
};
const build: GrammarItem = {
  id: 'b1', topic: 't1', type: 'build_sentence', prompt: 'Build the sentence', explanation: 'Verb first.',
  source: invented, english: 'The boy went', tokens: ['ذَهَبَ', 'الْوَلَدُ'],
};

const catalogOf = (items: GrammarItem[], topics = [topic('t1', 1), topic('t2', 2), topic('t3', 1, 'intermediate')]): GrammarCatalog => ({
  version: 1, topics, items, byId: new Map(items.map((i) => [i.id, i])),
});
const progressOf = (items: GrammarProgress['items'] = {}): GrammarProgress => ({ topics: {}, items });
const query = <T,>(data: T) => ({ data, error: null, refetch: jest.fn() });

let catalog = catalogOf([mc]);
let progress = progressOf();
const mutateAsync = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  mockNextId = 0;
  // 0.999 keeps every shuffle in catalog order, except build tokens which fall back to a rotation.
  jest.spyOn(Math, 'random').mockReturnValue(0.999);
  catalog = catalogOf([mc]);
  progress = progressOf();
  mutateAsync.mockResolvedValue({ queued: false });
  (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
  (useChapters as jest.Mock).mockReturnValue({ data: [{ id: 1, nameSimple: 'Al-Fatiha' }] });
  (useReviewGrammarItem as jest.Mock).mockReturnValue({ mutateAsync });
  (useGrammarCatalog as jest.Mock).mockImplementation(() => query(catalog));
  (useGrammarProgress as jest.Mock).mockImplementation(() => query(progress));
});
afterEach(() => jest.restoreAllMocks());

const wrap = (ui: ReactElement) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
    {ui}
  </SafeAreaProvider>
);
const press = async (el: Parameters<typeof fireEvent.press>[0]) => {
  await act(async () => {
    fireEvent.press(el);
  });
};
const drill = async (items: GrammarItem[], onClose = jest.fn()) => {
  catalog = catalogOf(items);
  await act(async () => {
    render(wrap(<GrammarDrill topicId="t1" onClose={onClose} />));
  });
  return onClose;
};
const explanationHidden = () =>
  screen.getByTestId('grammar-explanation', { includeHiddenElements: true }).props.accessibilityElementsHidden;

describe('GrammarHome', () => {
  it('renders both levels, the Next tag, mastery counts and opens a topic', async () => {
    catalog = catalogOf([mc, { ...tap, id: 'tap2', topic: 't2' }]);
    progress = progressOf({ mc1: { state: 'mastered', dueOn: '2026-12-01' } });
    await act(async () => {
      render(wrap(<GrammarHome />));
    });
    expect(screen.getByText(copy.grammarBeginner)).toBeTruthy();
    // t3 has nothing on the Mushaf yet, so it and its level are left out — no "0 of 0".
    expect(screen.queryByText(copy.grammarIntermediate)).toBeNull();
    expect(screen.queryByTestId('grammar-topic-t3')).toBeNull();
    // t1 is complete, so t2 is next.
    expect(screen.getAllByText(new RegExp(`^${copy.grammarNext}$`))).toHaveLength(1);
    expect(screen.getByRole('button', { name: new RegExp(`Topic t2.*${copy.grammarNext}`) })).toBeTruthy();
    expect(screen.getByText(copy.grammarMastered(1, 1))).toBeTruthy();
    expect(screen.queryByText(copy.grammarMastered(0, 0))).toBeNull();
    expect(screen.getByTestId('grammar-mixed')).toBeTruthy();
    // The Playground is gone (ADR 0012).
    expect(screen.queryByTestId('grammar-playground')).toBeNull();

    await press(screen.getByRole('button', { name: /^2, Topic t2/ }));
    expect(router.push).toHaveBeenCalledWith('/practice/grammar-topic?id=t2');
    await press(screen.getByTestId('grammar-mixed'));
    expect(router.push).toHaveBeenCalledWith('/practice/grammar-drill?mixed=1');
  });

  it('hides the Arabic terms when the learner turns them off in Customise', async () => {
    catalog = catalogOf([mc]);
    progress = progressOf({});
    await act(async () => {
      render(wrap(<GrammarHome />));
    });
    expect(screen.getByTestId('grammar-term-t1')).toBeTruthy();
    await act(async () => useStudyPrefs.setState({ ...DEFAULT_STUDY, arabicTerms: false }));
    expect(screen.queryByTestId('grammar-term-t1')).toBeNull();
    useStudyPrefs.setState({ ...DEFAULT_STUDY });
  });

  it('writes each term with its vowels only as the topic is learned: bare, then voweled, then gold', async () => {
    catalog = catalogOf([mc, { ...tap, id: 'tap2', topic: 't2' }]);
    progress = progressOf({});
    await act(async () => {
      render(wrap(<GrammarHome />));
    });
    // Untouched topics show the letters alone.
    expect(screen.getByTestId('grammar-term-t1')).toHaveTextContent(bareLetters('الاِسْم'));
    expect(screen.getByTestId('grammar-term-t2')).toHaveTextContent(bareLetters('الاِسْم'));
  });

  it('gives a topic its vowels once learning starts, and the full term once mastered', async () => {
    catalog = catalogOf([mc, { ...tap, id: 'tap2', topic: 't2' }]);
    progress = progressOf({ mc1: { state: 'mastered', dueOn: '2026-12-01' }, tap2: { state: 'learning', dueOn: '2026-12-01' } });
    await act(async () => {
      render(wrap(<GrammarHome />));
    });
    expect(screen.getByTestId('grammar-term-t1')).toHaveTextContent('الاِسْم');
    expect(screen.getByTestId('grammar-term-t2')).toHaveTextContent('الاِسْم');
  });

  it('shows Mixed practice from the start, as the board does, and one card per level', async () => {
    catalog = catalogOf([mc]);
    await act(async () => {
      render(wrap(<GrammarHome />));
    });
    expect(screen.getByText('Topic t1')).toBeTruthy();
    expect(screen.getByTestId('grammar-mixed')).toBeTruthy();
    expect(screen.getByTestId('grammar-level-beginner')).toBeTruthy();
    // The back control is a round 44 pt button, not "‹ Back" text.
    const back = StyleSheet.flatten(screen.getByTestId('grammar-back').props.style) as { width?: number; height?: number };
    expect(back.width).toBe(44);
    expect(back.height).toBe(44);
    expect(screen.queryByText(new RegExp('‹'))).toBeNull();
  });

  it('shows the load error with a retry, never the raw message', async () => {
    const refetch = jest.fn();
    (useGrammarCatalog as jest.Mock).mockReturnValue({ data: undefined, error: new Error('HTTP 500 boom'), refetch });
    await act(async () => {
      render(wrap(<GrammarHome />));
    });
    expect(screen.getByText(copy.grammarLoadError)).toBeTruthy();
    expect(screen.queryByText(/boom/)).toBeNull();
    await press(screen.getByRole('button', { name: copy.grammarRetry }));
    expect(refetch).toHaveBeenCalled();
  });
});

describe('GrammarHome gallery', () => {
  it('opens with the Look closer rooms, Al-Fātiḥah first, each Stop opening its Visit', async () => {
    await act(async () => {
      render(wrap(<GrammarHome />));
    });
    expect(screen.getByTestId('grammar-gallery')).toBeTruthy();
    expect(screen.getByText(copy.grammarRoomFatihah)).toBeTruthy();
    expect(screen.getByText(copy.grammarPractiseTitle)).toBeTruthy();
    await press(screen.getByTestId('grammar-stop-fatihah-praise'));
    expect(router.push).toHaveBeenCalledWith('/practice/grammar-visit?id=fatihah-praise');
    // A draft Stop says it is not yet reviewed.
    expect(within(screen.getByTestId('grammar-stop-past-created')).getByText(new RegExp(copy.visitDraftShort))).toBeTruthy();
    // No labels kept yet: no labels card.
    expect(screen.queryByTestId('grammar-labels')).toBeNull();
  });
});

describe('GrammarHome as its own screen', () => {
  beforeEach(() => {
    catalog = catalogOf([mc, { ...mc, id: 'mc2', topic: 't2' }, { ...mc, id: 'mc3', topic: 't3' }]);
  });

  it('has a title, a counted subtitle and a way back to Learn', async () => {
    await act(async () => {
      render(wrap(<GrammarHome />));
    });
    expect(screen.getByText(copy.grammarHomeTitle)).toBeTruthy();
    expect(screen.getByText(copy.grammarHomeSub(3))).toBeTruthy();
    (router.canGoBack as jest.Mock).mockReturnValue(false);
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: copy.readerBack }));
    });
    expect(router.replace).toHaveBeenCalledWith('/learn');
    (router.canGoBack as jest.Mock).mockReturnValue(true);
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: copy.readerBack }));
    });
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('numbers the topics in the order they are taught, across both levels', async () => {
    await act(async () => {
      render(wrap(<GrammarHome />));
    });
    expect(within(screen.getByTestId('grammar-topic-t1')).getByText('1')).toBeTruthy();
    expect(within(screen.getByTestId('grammar-topic-t2')).getByText('2')).toBeTruthy();
    expect(within(screen.getByTestId('grammar-topic-t3')).getByText('3')).toBeTruthy();
  });

  it('keeps the title and the way back, with no count, while topics load or fail', async () => {
    (useGrammarCatalog as jest.Mock).mockReturnValue({ data: undefined, error: new Error('x'), refetch: jest.fn() });
    await act(async () => {
      render(wrap(<GrammarHome />));
    });
    expect(screen.getByText(copy.grammarHomeTitle)).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.readerBack })).toBeTruthy();
    expect(screen.queryByText(/one small rule at a time/)).toBeNull();
  });
});

describe('GrammarTopicScreen', () => {
  it('shows the term, the rule card and practises the topic', async () => {
    const onPractise = jest.fn();
    await act(async () => {
      render(wrap(<GrammarTopicScreen topicId="t1" onBack={jest.fn()} onPractise={onPractise} />));
    });
    expect(screen.getByText('Topic t1')).toBeTruthy();
    expect(screen.getByText('Rule of t1')).toBeTruthy();
    expect(screen.getByText(copy.grammarRuleTitle)).toBeTruthy();
    expect(screen.getByText(copy.grammarExamples)).toBeTruthy();
    expect(screen.getByText('a book')).toBeTruthy();
    await press(screen.getByRole('button', { name: copy.grammarPractise }));
    expect(onPractise).toHaveBeenCalledWith('t1');
  });

  it('gives a way back from an unknown topic', async () => {
    const onBack = jest.fn();
    await act(async () => {
      render(wrap(<GrammarTopicScreen topicId="nope" onBack={onBack} onPractise={jest.fn()} />));
    });
    expect(screen.getByText(copy.grammarTopicMissing)).toBeTruthy();
    await press(screen.getByRole('button', { name: copy.grammarEmptyAction }));
    expect(onBack).toHaveBeenCalled();
  });
});

describe('GrammarDrill item types', () => {
  const choiceCases: [string, GrammarItem, string][] = [
    ['multiple_choice', mc, 'noun'],
    ['choose_ending', ending, 'لِلَّهِ'],
    ['find_root', root, 'ك ت ب'],
  ];
  it.each(choiceCases)('%s renders and a right pick shows the explanation', async (_, item, right) => {
    await drill([item]);
    expect(screen.getByText(isolateArabic(item.prompt))).toBeTruthy();
    expect(screen.getByText(copy.grammarProgress(1, 1))).toBeTruthy();
    // The explanation is reserved (mounted) but hidden until answered; Next is mounted but disabled.
    expect(explanationHidden()).toBe(true);
    expect(screen.getByRole('button', { name: copy.grammarNextQuestion })).toBeDisabled();

    const options = (item as { options: string[] }).options;
    await press(screen.getByRole('button', { name: copy.grammarOptionChip(1, options.length, right) }));
    expect(explanationHidden()).toBe(false);
    expect(screen.getByText(copy.grammarRight)).toBeTruthy();
    expect(screen.getByText(isolateArabic(item.explanation))).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.grammarOptionChip(1, options.length, right) }).props.accessibilityValue).toEqual({
      text: copy.grammarAnswerRight,
    });
    expect(screen.getByRole('button', { name: copy.grammarNextQuestion })).toBeEnabled();
  });

  it('choose_ending draws the blank as a slot and shows the Quran caption', async () => {
    await drill([ending]);
    expect(screen.getByTestId('grammar-blank', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('Al-Fatiha 1:2')).toBeTruthy();
  });

  it('find_root shows the word large above the options', async () => {
    await drill([root]);
    expect(screen.getByText('مَكْتُوبٌ')).toBeTruthy();
    expect(screen.getByText(copy.grammarRootLabel)).toBeTruthy();
  });

  it('tap_word renders word chips and a right tap shows the explanation', async () => {
    await drill([tap]);
    await press(screen.getByRole('button', { name: copy.grammarWordChip(1, 3, 'ذَهَبَ') }));
    expect(explanationHidden()).toBe(false);
    expect(screen.getByText(isolateArabic(tap.explanation))).toBeTruthy();
  });

  it('a wrong pick shows Try again and gives nothing away', async () => {
    await drill([mc]);
    await press(screen.getByRole('button', { name: copy.grammarOptionChip(2, 3, 'verb') }));
    expect(screen.getByText(copy.grammarWrong)).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.grammarOptionChip(2, 3, 'verb') }).props.accessibilityValue).toEqual({
      text: copy.grammarAnswerWrong,
    });
    expect(screen.getByRole('button', { name: copy.grammarNextQuestion })).toBeDisabled();
    await press(screen.getByRole('button', { name: copy.grammarTryAgain }));
    expect(explanationHidden()).toBe(true);
  });

  it('build_sentence: Check is disabled until every word is placed, then a right build explains', async () => {
    await drill([build]);
    expect(screen.getByText('“The boy went”')).toBeTruthy();
    const check = () => screen.getByRole('button', { name: copy.grammarCheck });
    expect(check()).toBeDisabled();
    // Tokens are rotated: [الْوَلَدُ, ذَهَبَ]; the right order is ذَهَبَ then الْوَلَدُ.
    await press(screen.getByRole('button', { name: copy.grammarWordChip(2, 2, 'ذَهَبَ') }));
    expect(haptics.select).toHaveBeenCalled();
    expect(check()).toBeDisabled();
    await press(screen.getByRole('button', { name: copy.grammarWordChip(1, 2, 'الْوَلَدُ') }));
    expect(check()).toBeEnabled();
    await press(check());
    expect(screen.getByText(build.explanation)).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.grammarNextQuestion })).toBeEnabled();
  });

  it('a placed word can be taken back out', async () => {
    await drill([build]);
    await press(screen.getByRole('button', { name: copy.grammarWordChip(2, 2, 'ذَهَبَ') }));
    await press(screen.getByRole('button', { name: copy.grammarWordChipUsed(1, 1, 'ذَهَبَ') }));
    expect(screen.getByRole('button', { name: copy.grammarWordChip(2, 2, 'ذَهَبَ') })).toBeTruthy();
  });

  it('notes a failed save inline with a retry, without blocking the drill', async () => {
    mutateAsync.mockRejectedValue(new Error('500'));
    await drill([mc, { ...mc, id: 'mc2' }]);
    await press(screen.getByRole('button', { name: copy.grammarOptionChip(1, 3, 'noun') }));
    expect(screen.getByText(copy.quizSaveFailed)).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.quizRetry })).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.grammarNextQuestion })).toBeEnabled();
  });
});

describe('GrammarDrill extras', () => {
  it('a Quran tap_word item shows its caption', async () => {
    await drill([{ ...tap, source: { kind: 'quran', chapter: 1, verse: 2 } }]);
    expect(screen.getByText('Al-Fatiha 1:2')).toBeTruthy();
  });

  it('notes an answer saved offline, quietly', async () => {
    mutateAsync.mockResolvedValue({ queued: true });
    await drill([mc, { ...mc, id: 'mc2' }]);
    await press(screen.getByRole('button', { name: copy.grammarOptionChip(1, 3, 'noun') }));
    expect(screen.getByText(copy.grammarSavedOffline)).toBeTruthy();
    expect(screen.queryByText(copy.quizSaveFailed)).toBeNull();
  });

  it('Hint opens the Rule Card sheet', async () => {
    await drill([mc]);
    expect(screen.queryByText('Rule of t1')).toBeNull();
    await press(screen.getByRole('button', { name: copy.grammarHint }));
    expect(screen.getByText('Rule of t1')).toBeTruthy();
  });

  it('summary shows unsaved answers and Retry sends them again', async () => {
    mutateAsync.mockRejectedValue(new Error('500'));
    await drill([mc]);
    await press(screen.getByRole('button', { name: copy.grammarOptionChip(1, 3, 'noun') }));
    await press(screen.getByRole('button', { name: copy.grammarNextQuestion }));
    expect(screen.getByText(copy.grammarUnsaved(1))).toBeTruthy();
    const calls = mutateAsync.mock.calls.length;
    mutateAsync.mockResolvedValue({ queued: false });
    await press(screen.getByRole('button', { name: copy.quizRetry }));
    expect(mutateAsync.mock.calls.length).toBeGreaterThan(calls);
    expect(screen.queryByText(copy.grammarUnsaved(1))).toBeNull();
  });
});

describe('GrammarDrill phases', () => {
  it('error: friendly copy, Try again and a way back; never the raw message', async () => {
    const refetch = jest.fn();
    (useGrammarCatalog as jest.Mock).mockReturnValue({ data: undefined, error: new Error('HTTP 503 upstream'), refetch });
    const onClose = jest.fn();
    await act(async () => {
      render(wrap(<GrammarDrill topicId="t1" onClose={onClose} />));
    });
    expect(screen.getByText(copy.grammarLoadError)).toBeTruthy();
    expect(screen.queryByText(/upstream/)).toBeNull();
    await press(screen.getByRole('button', { name: copy.grammarRetry }));
    expect(refetch).toHaveBeenCalled();
    await press(screen.getByRole('button', { name: copy.grammarEmptyAction }));
    expect(onClose).toHaveBeenCalled();
  });

  it('empty and no learner both offer a way back', async () => {
    // A topic with no questions at all says so, not "you've practised everything".
    const onClose = await drill([]);
    expect(screen.getByText(copy.grammarEmptyNone)).toBeTruthy();
    expect(screen.queryByText(copy.grammarEmpty)).toBeNull();
    await press(screen.getByRole('button', { name: copy.grammarEmptyAction }));
    expect(onClose).toHaveBeenCalled();

    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await drill([mc]);
    expect(screen.getByText(copy.grammarNoLearner)).toBeTruthy();
  });

  it('at the largest text size the footer buttons stack and both stay reachable', async () => {
    const big = { width: 390, height: 844, scale: 3, fontScale: 2 };
    const normal = { ...big, fontScale: 1 };
    await act(async () => Dimensions.set({ window: big, screen: big }));
    try {
      await drill([mc]);
      await press(screen.getByRole('button', { name: copy.grammarOptionChip(2, 3, 'verb') }));
      expect(screen.getByRole('button', { name: copy.grammarTryAgain })).toBeTruthy();
      expect(screen.getByRole('button', { name: copy.grammarNextQuestion })).toBeTruthy();
      await press(screen.getByRole('button', { name: copy.grammarTryAgain }));
      await press(screen.getByRole('button', { name: copy.grammarOptionChip(1, 3, 'noun') }));
      await press(screen.getByRole('button', { name: copy.grammarNextQuestion }));
      expect(screen.getByRole('button', { name: copy.done })).toBeTruthy();
      expect(screen.getByRole('button', { name: copy.grammarAgain })).toBeTruthy();
    } finally {
      await act(async () => Dimensions.set({ window: normal, screen: normal }));
    }
  });

  it('summary lists the missed items with their right answers, and Done leaves', async () => {
    const onClose = await drill([mc, tap]);
    // Miss the first question, then get it right.
    await press(screen.getByRole('button', { name: copy.grammarOptionChip(2, 3, 'verb') }));
    await press(screen.getByRole('button', { name: copy.grammarTryAgain }));
    await press(screen.getByRole('button', { name: copy.grammarOptionChip(1, 3, 'noun') }));
    await press(screen.getByRole('button', { name: copy.grammarNextQuestion }));
    // The second question in one go.
    await press(screen.getByRole('button', { name: copy.grammarWordChip(1, 3, 'ذَهَبَ') }));
    await press(screen.getByRole('button', { name: copy.grammarNextQuestion }));

    expect(screen.getByText(copy.grammarScore(1, 2))).toBeTruthy();
    expect(screen.getByText(copy.grammarRevisit)).toBeTruthy();
    expect(screen.getByText(isolateArabic(mc.prompt))).toBeTruthy();
    expect(screen.getByText('noun')).toBeTruthy();
    expect(screen.queryByText(tap.prompt)).toBeNull();

    await press(screen.getByRole('button', { name: copy.done }));
    expect(onClose).toHaveBeenCalled();
    // No figure the app cannot back up: the old card multiplied the score by 280.
    expect(screen.queryByText(/reinforced/)).toBeNull();
    expect(screen.queryByText(/what changed/i)).toBeNull();
  });
});
