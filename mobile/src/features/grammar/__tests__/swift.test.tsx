import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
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
import { haptics } from '../../../haptics';
import { GrammarDrillSwift } from '../swift/GrammarDrillSwift';
import { GrammarHomeSwift } from '../swift/GrammarHomeSwift';
import { GrammarTopicSwift } from '../swift/GrammarTopicSwift';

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
  useGlassOn: () => true,
  useIsActive: () => true,
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

type Mod = { $type: string; params: unknown[] };
const mods = (el: { props: { modifiers?: Mod[] } }) => el.props.modifiers ?? [];
const mod = (el: { props: { modifiers?: Mod[] } }, type: string) => mods(el).find((m) => m.$type === type)?.params[0];

const invented = { kind: 'invented' } as const;
const topic = (id: string, order: number, level: GrammarTopic['level'] = 'beginner'): GrammarTopic => ({
  id,
  level,
  order,
  title: `Topic ${id}`,
  arabicTerm: 'الاِسْم',
  transliteration: `al-${id}`,
  rule: `Rule of ${id}`,
  examples: [
    { arabic: 'كِتَابٌ', english: 'a book' },
    { arabic: 'قَلَمٌ', english: 'a pen' },
  ],
});
const mc: GrammarItem = {
  id: 'mc1',
  topic: 't1',
  type: 'multiple_choice',
  prompt: 'What is كِتَابٌ?',
  explanation: 'It names a thing.',
  source: invented,
  arabic: 'كِتَابٌ',
  options: ['noun', 'verb', 'particle'],
  answer: 0,
};
const ending: GrammarItem = {
  id: 'ce1',
  topic: 't1',
  type: 'choose_ending',
  prompt: 'Choose the ending',
  explanation: 'Subject is marfu.',
  source: { kind: 'quran', chapter: 1, verse: 2 },
  arabic: 'الْحَمْدُ ____ رَبِّ',
  options: ['لِلَّهِ', 'لِلَّهَ'],
  answer: 0,
};
const tap: GrammarItem = {
  id: 'tap1',
  topic: 't1',
  type: 'tap_word',
  prompt: 'Tap the verb',
  explanation: 'ذَهَبَ is the verb.',
  source: invented,
  words: ['ذَهَبَ', 'الْوَلَدُ', 'إِلَى'],
  answer: 0,
};
const build: GrammarItem = {
  id: 'b1',
  topic: 't1',
  type: 'build_sentence',
  prompt: 'Build the sentence',
  explanation: 'Verb first.',
  source: invented,
  english: 'The boy went',
  tokens: ['ذَهَبَ', 'الْوَلَدُ'],
};

const catalogOf = (items: GrammarItem[], topics = [topic('t1', 1), topic('t2', 2), topic('t3', 1, 'intermediate')]): GrammarCatalog => ({
  version: 1,
  topics,
  items,
  byId: new Map(items.map((i) => [i.id, i])),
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
const drill = async (items: GrammarItem[], onClose = jest.fn(), topicId: string | null = 't1') => {
  catalog = catalogOf(items);
  await act(async () => {
    render(wrap(<GrammarDrillSwift topicId={topicId ?? undefined} onClose={onClose} />));
  });
  return onClose;
};
const button = (name: string) => screen.getByRole('button', { name });
const explanationHidden = () => mod(screen.getByTestId('grammar-explanation', { includeHiddenElements: true }), 'accessibilityHidden');
const footer = () => within(screen.getByTestId('swift-page-footer'));

describe('GrammarHomeSwift', () => {
  it('lists both levels with the Next tag and mastery, and opens a topic or mixed practice', async () => {
    catalog = catalogOf([mc, { ...tap, id: 'tap2', topic: 't2' }]);
    progress = progressOf({ mc1: { state: 'mastered', dueOn: '2026-12-01' } });
    await act(async () => {
      render(wrap(<GrammarHomeSwift />));
    });
    expect(screen.getByText(copy.grammarBeginner)).toBeTruthy();
    expect(screen.getByText(copy.grammarIntermediate)).toBeTruthy();
    expect(screen.getAllByText(new RegExp(`^${copy.grammarNext}`))).toHaveLength(1);
    expect(screen.getByText(copy.grammarMastered(1, 1))).toBeTruthy();
    expect(screen.queryByText(copy.grammarMastered(0, 0))).toBeNull();
    // The Playground is left out of the MVP.
    expect(screen.queryByText('Ayah Grammar Playground')).toBeNull();
    // The topic's Arabic term is React Native text in a host, read as Arabic.
    expect(screen.getAllByText('الاِسْم')[0].props.accessibilityLanguage).toBe('ar');

    await press(screen.getByRole('button', { name: new RegExp(`^2, Topic t2.*${copy.grammarNext}`) }));
    expect(router.push).toHaveBeenCalledWith('/practice/grammar-topic?id=t2');
    await press(screen.getByRole('button', { name: `${copy.grammarMixedTitle}, ${copy.grammarMixedBody}` }));
    expect(router.push).toHaveBeenCalledWith('/practice/grammar-drill?mixed=1');
  });

  it('shows the friendly load error with a retry, never the raw message', async () => {
    const refetch = jest.fn();
    (useGrammarCatalog as jest.Mock).mockReturnValue({ data: undefined, error: new Error('HTTP 500 boom'), refetch });
    await act(async () => {
      render(wrap(<GrammarHomeSwift />));
    });
    expect(screen.getByText(copy.grammarLoadError)).toBeTruthy();
    expect(screen.queryByText(/boom/)).toBeNull();
    await press(button(copy.grammarRetry));
    expect(refetch).toHaveBeenCalled();
  });
});

describe('GrammarHomeSwift as its own screen', () => {
  it('has a title, a counted subtitle and a way back to Learn', async () => {
    await act(async () => {
      render(wrap(<GrammarHomeSwift />));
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
      render(wrap(<GrammarHomeSwift />));
    });
    expect(within(screen.getByTestId('grammar-topic-t1')).getByText('1')).toBeTruthy();
    expect(within(screen.getByTestId('grammar-topic-t2')).getByText('2')).toBeTruthy();
    expect(within(screen.getByTestId('grammar-topic-t3')).getByText('3')).toBeTruthy();
  });

  it('keeps the title and the way back, with no count, while topics load or fail', async () => {
    (useGrammarCatalog as jest.Mock).mockReturnValue({ data: undefined, error: new Error('x'), refetch: jest.fn() });
    await act(async () => {
      render(wrap(<GrammarHomeSwift />));
    });
    expect(screen.getByText(copy.grammarHomeTitle)).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.readerBack })).toBeTruthy();
    expect(screen.queryByText(/topic/)).toBeNull();
  });
});

describe('GrammarTopicSwift', () => {
  it('shows the term, the rule card, and practises the topic from the pinned footer', async () => {
    const onPractise = jest.fn();
    const onBack = jest.fn();
    await act(async () => {
      render(wrap(<GrammarTopicSwift topicId="t1" onBack={onBack} onPractise={onPractise} />));
    });
    expect(screen.getByText('Topic t1')).toBeTruthy();
    expect(screen.getByText('Rule of t1')).toBeTruthy();
    expect(screen.getByText('a book')).toBeTruthy();
    await press(footer().getByRole('button', { name: copy.grammarPractise }));
    expect(onPractise).toHaveBeenCalledWith('t1');
    await press(within(screen.getByTestId('swift-page-top')).getByRole('button', { name: copy.readerBack }));
    expect(onBack).toHaveBeenCalled();
  });

  it('gives a way back from an unknown topic', async () => {
    const onBack = jest.fn();
    await act(async () => {
      render(wrap(<GrammarTopicSwift topicId="nope" onBack={onBack} onPractise={jest.fn()} />));
    });
    expect(screen.getByText(copy.grammarTopicMissing)).toBeTruthy();
    expect(screen.queryByTestId('swift-page-footer')).toBeNull();
    await press(button(copy.grammarEmptyAction));
    expect(onBack).toHaveBeenCalled();
  });
});

describe('GrammarDrillSwift question', () => {
  it('shows "1 of 2", Hint and Close in the top row; Next is mounted but disabled', async () => {
    await drill([mc, { ...mc, id: 'mc2' }]);
    const top = within(screen.getByTestId('swift-page-top'));
    expect(top.getByText(copy.grammarProgress(1, 2))).toBeTruthy();
    expect(top.getByRole('button', { name: copy.readerClose })).toBeTruthy();
    expect(top.getByRole('button', { name: copy.grammarHint })).toBeTruthy();
    expect(top.getByRole('progressbar').props.accessibilityValue.now).toBe(0.5);
    expect(screen.getByText(mc.prompt)).toBeTruthy();
    expect(explanationHidden()).toBe(true);
    expect(footer().getByRole('button', { name: copy.grammarNextQuestion })).toBeDisabled();
  });

  it('a wrong pick: native option marked incorrect, Try again, nothing given away; then right, then Next', async () => {
    await drill([mc, { ...mc, id: 'mc2' }]);
    await press(button(copy.grammarOptionChip(2, 3, 'verb')));
    expect(haptics.warn).toHaveBeenCalled();
    expect(mod(button(copy.grammarOptionChip(2, 3, 'verb')), 'accessibilityValue')).toBe(copy.grammarAnswerWrong);
    expect(screen.getByText(copy.grammarWrong)).toBeTruthy();
    expect(screen.queryByText(mc.explanation)).toBeNull();
    expect(screen.getByText(copy.grammarWrongNudge)).toBeTruthy();
    expect(footer().getByRole('button', { name: copy.grammarNextQuestion })).toBeDisabled();

    await press(footer().getByRole('button', { name: copy.grammarTryAgain }));
    expect(explanationHidden()).toBe(true);
    expect(footer().queryByRole('button', { name: copy.grammarTryAgain })).toBeNull();

    await press(button(copy.grammarOptionChip(1, 3, 'noun')));
    expect(haptics.success).toHaveBeenCalled();
    const right = button(copy.grammarOptionChip(1, 3, 'noun'));
    expect(mod(right, 'accessibilityValue')).toBe(copy.grammarAnswerRight);
    expect(mod(right, 'buttonStyle')).toBe('borderedProminent');
    expect(explanationHidden()).toBe(false);
    expect(screen.getByText(copy.grammarRight)).toBeTruthy();
    expect(mod(screen.getByText(mc.explanation), 'accessibilityHidden')).toBe(false);

    await press(footer().getByRole('button', { name: copy.grammarNextQuestion }));
    expect(within(screen.getByTestId('swift-page-top')).getByText(copy.grammarProgress(2, 2))).toBeTruthy();
  });

  it('hosts the React Native sentence card: the blank slot, the Quran caption, and Arabic options in Amiri', async () => {
    await drill([ending]);
    expect(screen.getByTestId('grammar-blank', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('Al-Fatiha 1:2')).toBeTruthy();
    expect(mod(screen.getByText('لِلَّهِ'), 'font')).toMatchObject({ family: 'AmiriQuran' });
  });

  it('tap_word: hosted word chips answer the question', async () => {
    await drill([tap]);
    await press(button(copy.grammarWordChip(1, 3, 'ذَهَبَ')));
    expect(explanationHidden()).toBe(false);
    const word = screen.getAllByText('ذَهَبَ')[0];
    expect(StyleSheet.flatten(word.props.style).fontFamily).toBe('AmiriQuran');
  });

  it('build_sentence: Check stays disabled until every word is placed, then a right build explains', async () => {
    await drill([build]);
    const check = () => footer().getByRole('button', { name: copy.grammarCheck });
    expect(check()).toBeDisabled();
    await press(button(copy.grammarWordChip(2, 2, 'ذَهَبَ')));
    expect(check()).toBeDisabled();
    await press(button(copy.grammarWordChip(1, 2, 'الْوَلَدُ')));
    expect(check()).toBeEnabled();
    await press(check());
    expect(screen.getByText(build.explanation)).toBeTruthy();
    expect(footer().queryByRole('button', { name: copy.grammarCheck })).toBeNull();
    expect(footer().getByRole('button', { name: copy.grammarNextQuestion })).toBeEnabled();
  });

  it('mixed practice names the topic above the prompt', async () => {
    progress = progressOf({ mc1: { state: 'learning', dueOn: '2020-01-01' } });
    await drill([mc], jest.fn(), null);
    expect(screen.getByText('Topic t1')).toBeTruthy();
  });

  it('notes a failed save with a retry, and an offline save quietly', async () => {
    mutateAsync.mockRejectedValue(new Error('500'));
    await drill([mc, { ...mc, id: 'mc2' }]);
    await press(button(copy.grammarOptionChip(1, 3, 'noun')));
    expect(screen.getByText(copy.quizSaveFailed)).toBeTruthy();
    expect(button(copy.quizRetry)).toBeTruthy();
    expect(footer().getByRole('button', { name: copy.grammarNextQuestion })).toBeEnabled();
    await screen.unmount();

    mutateAsync.mockResolvedValue({ queued: true });
    await drill([mc, { ...mc, id: 'mc2' }]);
    await press(button(copy.grammarOptionChip(1, 3, 'noun')));
    expect(screen.getByText(copy.grammarSavedOffline)).toBeTruthy();
    expect(screen.queryByText(copy.quizSaveFailed)).toBeNull();
  });

  it('Hint opens the Rule Card in the native sheet, and its close button shuts it', async () => {
    // The module object itself (not an `import *` copy), so the screen renders through the spy.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const sheetSpy = jest.spyOn(require('@expo/ui/swift-ui') as typeof import('@expo/ui/swift-ui'), 'BottomSheet');
    const presented = () => sheetSpy.mock.calls.at(-1)?.[0].isPresented;
    await drill([mc]);
    expect(presented()).toBe(false);
    expect(screen.queryByTestId('grammar-rule-sheet')).toBeNull();
    await press(button(copy.grammarHint));
    const sheet = within(screen.getByTestId('grammar-rule-sheet'));
    expect(sheet.getByText('Rule of t1')).toBeTruthy();
    expect(sheet.getByText('a book')).toBeTruthy();
    expect(presented()).toBe(true);
    await press(sheet.getByRole('button', { name: copy.readerClose }));
    expect(presented()).toBe(false);
    // The content stays until the sheet reports it has slid away; the hook's flag is closed.
    expect(screen.getByTestId('grammar-rule-sheet')).toBeTruthy();
  });
});

describe('GrammarDrillSwift phases', () => {
  it('error: friendly copy, Try again, then a way back; never the raw message', async () => {
    const refetch = jest.fn();
    (useGrammarCatalog as jest.Mock).mockReturnValue({ data: undefined, error: new Error('upstream 502'), refetch });
    const onClose = jest.fn();
    await act(async () => {
      render(wrap(<GrammarDrillSwift topicId="t1" onClose={onClose} />));
    });
    expect(screen.getByText(copy.grammarLoadError)).toBeTruthy();
    expect(screen.queryByText(/upstream/)).toBeNull();
    const [retry, back] = screen.getAllByRole('button').filter((b) => b.props.accessibilityLabel !== copy.readerClose);
    expect(retry.props.accessibilityLabel).toBe(copy.grammarRetry);
    expect(back.props.accessibilityLabel).toBe(copy.grammarEmptyAction);
    await press(retry);
    expect(refetch).toHaveBeenCalled();
    await press(back);
    expect(onClose).toHaveBeenCalled();
  });

  it('empty and no learner: a sentence and a way back', async () => {
    const onClose = await drill([]);
    expect(screen.getByText(copy.grammarEmpty)).toBeTruthy();
    await press(button(copy.grammarEmptyAction));
    expect(onClose).toHaveBeenCalled();
    await screen.unmount();

    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    const onClose2 = await drill([mc]);
    expect(screen.getByText(copy.grammarNoLearner)).toBeTruthy();
    await press(button(copy.grammarEmptyAction));
    expect(onClose2).toHaveBeenCalled();
  });

  it('summary: score, missed items, unsaved retry, Practise again and Done', async () => {
    mutateAsync.mockRejectedValue(new Error('500'));
    const onClose = await drill([mc, tap]);
    await press(button(copy.grammarOptionChip(2, 3, 'verb')));
    await press(button(copy.grammarTryAgain));
    await press(button(copy.grammarOptionChip(1, 3, 'noun')));
    await press(button(copy.grammarNextQuestion));
    await press(button(copy.grammarWordChip(1, 3, 'ذَهَبَ')));
    await press(button(copy.grammarNextQuestion));

    expect(screen.getByTestId('grammar-summary-swift')).toBeTruthy();
    expect(haptics.complete).toHaveBeenCalled();
    expect(screen.getByText(copy.grammarScore(1, 2))).toBeTruthy();
    expect(screen.getByText(copy.grammarRevisit)).toBeTruthy();
    expect(screen.getByText(mc.prompt)).toBeTruthy();
    // No figure the app cannot back up: the old card multiplied the score by 280.
    expect(screen.queryByText(/reinforced/)).toBeNull();
    expect(screen.queryByText(/what changed/i)).toBeNull();
    expect(screen.queryByText(tap.prompt)).toBeNull();

    expect(screen.getByText(copy.grammarUnsaved(2))).toBeTruthy();
    mutateAsync.mockResolvedValue({ queued: false });
    await press(button(copy.quizRetry));
    expect(screen.queryByText(copy.grammarUnsaved(2))).toBeNull();

    await press(footer().getByRole('button', { name: copy.done }));
    expect(onClose).toHaveBeenCalled();
    await press(footer().getByRole('button', { name: copy.grammarAgain }));
    expect(screen.queryByTestId('grammar-summary-swift')).toBeNull();
  });
});
