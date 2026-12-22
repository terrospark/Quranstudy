import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { copy } from '../../../copy';
import { page1Verses } from '../../../test-utils/page1';
import { palette } from '../../../theme/palettes';
import { AR, NATURAL_LINE } from '../../grammar/arabicFace';
import { contrastRatio } from '../../prayer/colours';
import { QuranLessonScreen } from '../QuranLessonScreen';
import { QuranLessonSwift } from '../swift/QuranLessonSwift';
import { uthmanicHafsText } from '../../reader/uthmanicHafsText';
import { learnText } from '../learnText';
import { useLessonSession } from '../useLessonSession';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
}));
jest.mock('../useLessonSession', () => ({ useLessonSession: jest.fn() }));
// The real words of page 1, with a stand-in where Quran Foundation's translation goes.
const mockVerses = page1Verses.map((v) => ({ ...v, translations: [{ text: `QF translation of ${v.verseKey}`, resourceName: 'QF resource' }] }));
jest.mock('../../../api/queries', () => ({
  useRecitation: jest.fn(() => ({ data: [{}] })),
  useVerseByKey: (key: string) => ({ data: mockVerses.find((v) => v.verseKey === key), isError: false, refetch: jest.fn() }),
}));
jest.mock('../../reader/studyGlyph', () => ({ useStudyGlyph: () => undefined }));
jest.mock('../../reader/useNowPlayingMeta', () => ({ useNowPlayingMeta: () => ({}) }));
jest.mock('../../../audio/player', () => {
  const state = { chapter: null, verseKey: null, playing: false, toggle: jest.fn(), playChapter: jest.fn(), playWord: jest.fn() };
  const usePlayer = Object.assign((sel: (s: typeof state) => unknown) => sel(state), { getState: () => state });
  return { usePlayer };
});
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('../../../ui/a11y', () => ({
  ...jest.requireActual('../../../ui/a11y'),
  useA11y: () => ({ reduceMotion: false, reduceTransparency: false }),
  useGlassOn: () => true,
  useIsActive: () => true,
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

/** A Mushaf word as Quran Foundation sends it. The typed Arabic beside a place must never reach the screen. */
const quran = (location: string) => page1Verses.flatMap((v) => v.words).find((w) => w.location === location)!.textUthmani!;

const plain = {
  id: 't1',
  arabic: 'typed word 1',
  places: ['1:1:1'],
  transliteration: 'bi-smi',
  meaning: 'In the name of',
  segments: [{ arabic: 'بِـ', role: 'preposition', gloss: 'in' }],
  grammarNote: 'Note 1',
};
const rooted = {
  ...plain,
  id: 't2',
  arabic: 'typed word 2',
  places: ['1:2:1'],
  meaning: 'The praise',
  root: 'ح م د',
  rootOccurrences: 12,
  rootSiblings: [{ lemma: 'حَمِيد', meaning: 'praiseworthy', known: false }],
};
const question = {
  id: 'p1',
  prompt: 'What does this mean?',
  arabic: 'typed question',
  places: ['1:1:1'],
  options: ['from', 'in / with', 'upon'],
  answer: 1,
  explanation: 'It means in or with.',
};
const apply = {
  chapter: 1,
  verse: 2,
  verseKey: '1:2',
  caption: 'Al-Fātiḥah 1:2',
  translation: 'typed translation',
  words: [
    { arabic: 'typed word 2', gloss: 'typed gloss 1', known: true, root: 'ح م د' },
    { arabic: 'typed word 3', gloss: 'typed gloss 2', known: false },
  ],
};
const lesson = { id: 'l1', title: 'In the Name & Praise', arabicTitle: 'typed title', teach: [plain, rooted], practice: [question], apply };

const teach = (over: object = {}) => ({
  phase: 'teach',
  lesson,
  index: 0,
  total: 2,
  item: plain,
  canPrev: false,
  prev: jest.fn(),
  next: jest.fn(),
  ...over,
});
const option = (label: string, mark: string | null = null) => ({ label, mark, locked: false });
const practice = (over: object = {}) => ({
  phase: 'practice',
  lesson,
  index: 0,
  total: 1,
  item: question,
  prompt: question.prompt,
  options: question.options.map((o) => option(o)),
  feedback: { tone: 'idle', status: '', showExplanation: false, body: '' },
  canRetry: false,
  canAdvance: false,
  pick: jest.fn(),
  retry: jest.fn(),
  next: jest.fn(),
  ...over,
});
const read = (over: object = {}) => ({
  phase: 'apply',
  lesson,
  apply,
  selectedWordIndex: null,
  selectWord: jest.fn(),
  completing: false,
  completeError: null,
  complete: jest.fn(),
  ...over,
});

const done = (over: object = {}) => ({
  phase: 'done',
  lesson,
  place: { n: 1, total: 3, stage: 'Foundations' },
  occurrences: null,
  itemsAdded: 2,
  finish: jest.fn(),
  ...over,
});
const opened = [
  { chapter: 1, verse: 1, verseKey: '1:1', caption: 'Al-Fātiḥah 1:1' },
  { chapter: 1, verse: 2, verseKey: '1:2', caption: 'Al-Fātiḥah 1:2' },
];

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const show = (ui: ReactElement) => render(<SafeAreaProvider initialMetrics={metrics}>{ui}</SafeAreaProvider>);
const given = (view: object) => (useLessonSession as jest.Mock).mockReturnValue(view);
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));

beforeEach(() => jest.clearAllMocks());

describe.each([
  ['native', QuranLessonScreen],
  ['SwiftUI', QuranLessonSwift],
])('Lesson screen (%s)', (_name, Screen) => {
  const open = async (view: object, onClose = jest.fn()) => {
    given(view);
    await show(<Screen lessonId="l1" onClose={onClose} />);
    return onClose;
  };

  it('teaches a word: where you are, the word, its meaning, its parts and the note', async () => {
    const view = teach();
    await open(view);
    expect(screen.getByText(copy.lessonTeachStep(1, 2))).toBeTruthy();
    expect(screen.getByRole('button', { name: quran('1:1:1') })).toBeTruthy();
    expect(screen.queryByText(/typed/)).toBeNull();
    expect(screen.getByText('bi-smi')).toBeTruthy();
    expect(screen.getByText('In the name of')).toBeTruthy();
    expect(screen.getByText('بِـ')).toBeTruthy();
    expect(screen.getByText('preposition')).toBeTruthy();
    expect(screen.getByText('in')).toBeTruthy();
    expect(screen.getByText('Note 1')).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.lessonListen('Al-Fātiḥah 1:2') })).toBeTruthy();
    expect(screen.queryByRole('button', { name: learnText.lessonBackOneStep })).toBeNull();
    await press(copy.lessonNextWord);
    expect(view.next).toHaveBeenCalled();
  });

  it('says nothing about a root when the word has none', async () => {
    await open(teach());
    expect(screen.queryByText(copy.lessonRoot)).toBeNull();
    expect(screen.queryByText(/Quran/)).toBeNull();
  });

  it('shows the root, how often it appears and its family when the lesson carries them', async () => {
    const view = teach({ index: 1, item: rooted, canPrev: true });
    await open(view);
    expect(screen.getByText(copy.lessonTeachStep(2, 2))).toBeTruthy();
    expect(screen.getByText(copy.lessonRoot)).toBeTruthy();
    expect(screen.getByText('ح م د')).toBeTruthy();
    expect(screen.getByText(copy.lessonRootOccurs(12))).toBeTruthy();
    expect(screen.getByText('حَمِيد')).toBeTruthy();
    expect(screen.getByText('praiseworthy')).toBeTruthy();
    expect(screen.getByText(copy.lessonUpcoming)).toBeTruthy();
    await press(learnText.lessonBackOneStep);
    expect(view.prev).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: copy.lessonStartPractice })).toBeTruthy();
  });

  it('asks a question and takes an answer', async () => {
    const view = practice();
    await open(view);
    expect(screen.getByText(copy.lessonPracticeStep(1, 1))).toBeTruthy();
    expect(screen.getByText('What does this mean?')).toBeTruthy();
    expect(screen.getByRole('button', { name: quran('1:1:1') })).toBeTruthy();
    expect(screen.queryByText(/typed/)).toBeNull();
    await press('in / with');
    expect(view.pick).toHaveBeenCalledWith(1);
    expect(screen.getByRole('button', { name: copy.lessonReadInAyah })).toBeTruthy();
  });

  it('after a wrong answer says so and offers another try', async () => {
    const view = practice({
      options: [option('from', 'wrong'), option('in / with'), option('upon')],
      feedback: { tone: 'wrong', status: copy.grammarWrong, showExplanation: false, body: copy.grammarWrongNudge },
      canRetry: true,
    });
    await open(view);
    expect(screen.getByText(copy.grammarWrong)).toBeTruthy();
    expect(screen.getByText(copy.grammarWrongNudge)).toBeTruthy();
    await press(copy.grammarTryAgain);
    expect(view.retry).toHaveBeenCalled();
  });

  it('shows the explanation once the answer is right or revealed', async () => {
    await open(
      practice({
        options: [option('from'), option('in / with', 'right'), option('upon')],
        feedback: { tone: 'right', status: copy.grammarRight, showExplanation: true, body: 'It means in or with.' },
        canAdvance: true,
      }),
    );
    expect(screen.getByText('It means in or with.')).toBeTruthy();
  });

  it('reads the words in an ayah, naming the ones just learned', async () => {
    const view = read();
    await open(view);
    expect(screen.getByText(copy.lessonReadStep)).toBeTruthy();
    expect(screen.getByText(copy.lessonReadBody('Al-Fātiḥah 1:2'))).toBeTruthy();
    expect(screen.getByText('QF translation of 1:2')).toBeTruthy();
    expect(screen.queryByText(/typed/)).toBeNull();
    expect(screen.getByRole('button', { name: `${quran('1:2:1')}, ${copy.lessonLearnedHere}` })).toBeTruthy();
    await press(quran('1:2:2'));
    expect(view.selectWord).toHaveBeenCalledWith(1);
    await press(copy.lessonComplete);
    expect(view.complete).toHaveBeenCalled();
  });

  it('shows a tapped word with its meaning, root and whether it was learned here', async () => {
    await open(read({ selectedWordIndex: 0 }));
    expect(screen.getByText('All praises and thanks')).toBeTruthy();
    expect(screen.queryByText(/typed/)).toBeNull();
    expect(screen.getByText('ح م د')).toBeTruthy();
    expect(screen.getByText(copy.lessonLearnedHere)).toBeTruthy();
  });

  it('a tapped word that was not taught here is a preview, with no root line when it has none', async () => {
    await open(read({ selectedWordIndex: 1 }));
    expect(screen.getByText('(be) to Allah')).toBeTruthy();
    expect(screen.getByText(copy.lessonPreviewWord)).toBeTruthy();
    expect(screen.queryByText(copy.lessonRoot)).toBeNull();
  });

  it('says it is saving, and says so when saving failed', async () => {
    await open(read({ completing: true, completeError: copy.lessonSaveError }));
    expect(screen.getByRole('button', { name: copy.lessonSaving })).toBeTruthy();
    expect(screen.getByText(copy.lessonSaveError)).toBeTruthy();
  });

  it.each([
    ['the first word', () => teach(), 1],
    ['the second word', () => teach({ index: 1, item: rooted }), 2],
    ['the question', () => practice(), 3],
    ['the ayah', () => read(), 4],
  ])('one progress bar runs through the whole lesson: %s', async (_step, view, now) => {
    await open(view());
    const bar = screen.getByRole('progressbar');
    expect(bar.props.accessibilityLabel).toBe(copy.lessonProgressLabel(now, 4));
    expect(bar.props.accessibilityValue).toEqual({ min: 0, max: 4, now });
  });

  it.each([
    ['learning a word', () => teach(), 1],
    ['answering a question', () => practice(), 2],
    ['reading the ayah', () => read(), 3],
  ])('the bar is three parts, Learn, Try and Read, filled up to the part in progress: %s', async (_step, view, on) => {
    await open(view());
    const bar = screen.getByTestId('lesson-parts');
    expect(within(bar).getByText(learnText.lessonPhaseLearn)).toBeTruthy();
    expect(within(bar).getByText(learnText.lessonPhasePractice)).toBeTruthy();
    expect(within(bar).getByText(learnText.lessonPhaseRead)).toBeTruthy();
    expect(within(bar).getAllByTestId('lesson-part-on')).toHaveLength(on);
    expect(within(bar).queryAllByTestId('lesson-part-off')).toHaveLength(3 - on);
  });

  it('a finished lesson shows the gold badge', async () => {
    await open(done());
    expect(screen.getByTestId('lesson-done-badge', { includeHiddenElements: true })).toBeTruthy();
  });

  it('the done screen says what was finished and where it sits', async () => {
    const view = done();
    await open(view);
    expect(screen.getByText(copy.lessonCompleteTitle)).toBeTruthy();
    expect(screen.getByText(lesson.title)).toBeTruthy();
    expect(screen.getByRole('button', { name: quran('1:1:1') })).toBeTruthy();
    expect(screen.getByRole('button', { name: quran('1:2:1') })).toBeTruthy();
    expect(screen.queryByText(/typed/)).toBeNull();
    expect(screen.getByText(copy.lessonCompletePlace(1, 3, 'Foundations'))).toBeTruthy();
    expect(screen.getByText(copy.lessonItemsAdded(2))).toBeTruthy();
    await press(copy.backToLessons);
    expect(view.finish).toHaveBeenCalled();
  });

  it('the done screen says nothing was added to review when nothing was', async () => {
    await open(done({ itemsAdded: null }));
    expect(screen.queryByText(/review/i)).toBeNull();
    expect(screen.getByText(copy.lessonCompleteTitle)).toBeTruthy();
  });

  it.each([
    ['a word', () => teach()],
    ['a rooted word', () => teach({ index: 1, item: rooted, canPrev: true })],
    ['a question', () => practice()],
    ['the ayah', () => read()],
  ])('teaching letters use the lesson face in a line that fits it, and only Mushaf words a Quran face: %s', async (_step, view) => {
    await open(view());
    type Node = { props?: { style?: unknown }; children?: unknown[] | null };
    const styles: { fontFamily?: string; fontSize?: number; lineHeight?: number }[] = [];
    const walk = (node: unknown) => {
      if (Array.isArray(node)) return node.forEach(walk);
      if (!node || typeof node !== 'object') return;
      const n = node as Node;
      if (n.props?.style) styles.push(StyleSheet.flatten(n.props.style as never) ?? {});
      n.children?.forEach(walk);
    };
    walk(screen.toJSON());
    expect(styles.filter((st) => st.fontFamily === 'AmiriQuran')).toEqual([]);
    expect(styles.filter((st) => st.fontFamily === 'UthmanicHafs').length).toBeGreaterThan(0);
    for (const st of styles.filter((s) => s.fontFamily === AR)) {
      expect(st.lineHeight! / st.fontSize!).toBeGreaterThanOrEqual(NATURAL_LINE.ScheherazadeNew);
    }
  });

  it('marks a right and a wrong answer with a sign and in words, not by colour alone', async () => {
    await open(
      practice({
        options: [option('from', 'wrong'), option('in / with', 'right'), option('upon')],
        feedback: { tone: 'right', status: copy.grammarRight, showExplanation: true, body: 'It means in or with.' },
      }),
    );
    const said = (name: string) => {
      const b = screen.getByRole('button', { name });
      const mod = (b.props.modifiers as { $type: string; params: unknown[] }[] | undefined)?.find((m) => m.$type === 'accessibilityValue');
      return b.props.accessibilityValue?.text ?? mod?.params[0];
    };
    const sign = (name: string, native: string, swift: string) => {
      const inside = within(screen.getByRole('button', { name }));
      return inside.queryByTestId(native) ?? inside.queryByTestId(swift);
    };
    expect(said('in / with')).toBe(copy.quizCorrect);
    expect(said('from')).toBe(copy.quizIncorrect);
    expect(said('upon')).toBeUndefined();
    expect(sign('in / with', 'lesson-mark-right', 'symbol-checkmark')).toBeTruthy();
    expect(sign('from', 'lesson-mark-wrong', 'symbol-xmark')).toBeTruthy();
    expect(sign('upon', 'lesson-mark-right', 'symbol-checkmark')).toBeNull();
    expect(sign('upon', 'lesson-mark-wrong', 'symbol-xmark')).toBeNull();
  });

  it('the done screen shows an occurrence count only when there is a real one', async () => {
    await open(done());
    expect(screen.queryByText(/in the Quran/)).toBeNull();
    expect(screen.queryByText(copy.lessonCompletePlace(1, 3, 'Foundations'))).toBeTruthy();
    await screen.unmount();
    await open(done({ occurrences: 12, place: null }));
    expect(screen.getByText(copy.lessonOccurrences(12))).toBeTruthy();
    expect(screen.queryByText(/Foundations/)).toBeNull();
  });

  it('the done screen lists the ayat the lesson opened and reads the first', async () => {
    await open(done({ lesson: { ...lesson, unlockedAyahs: opened } }));
    expect(screen.getByText(copy.lessonAyatOpen(2))).toBeTruthy();
    expect(screen.getAllByText('Al-Fātiḥah 1:1').length).toBeGreaterThan(0);
    expect(screen.getByText('Al-Fātiḥah 1:2')).toBeTruthy();
    await press(copy.readSurah('Al-Fātiḥah 1:1'));
    expect(router.push).toHaveBeenCalledWith('/reader/1?verse=1');
  });

  it('the done screen offers nothing to read when the lesson opened no ayah', async () => {
    await open(done());
    expect(screen.queryByText(copy.lessonAyatOpen(1))).toBeNull();
    expect(screen.queryByRole('button', { name: /^Read / })).toBeNull();
  });

  it('a lesson that does not exist says so and closes', async () => {
    const onClose = await open({ phase: 'notfound' });
    expect(screen.getByText(copy.lessonNotFound)).toBeTruthy();
    await press(copy.readerClose);
    expect(onClose).toHaveBeenCalled();
  });
});

describe('Lesson screen (native) sizes and colours', () => {
  it('answers are at least 48 points tall and wrap', async () => {
    given(practice());
    await show(<QuranLessonScreen lessonId="l1" onClose={jest.fn()} />);
    const style = StyleSheet.flatten(screen.getByRole('button', { name: 'in / with' }).props.style);
    expect(style.minHeight).toBeGreaterThanOrEqual(48);
    expect(style.height).toBeUndefined();
  });

  it('the taught word is large, its meaning 24, its parts tinted tiles', async () => {
    given(teach());
    await show(<QuranLessonScreen lessonId="l1" onClose={jest.fn()} />);
    const word = within(screen.getByTestId('mushaf-ayah-1:1')).getByText(uthmanicHafsText(quran('1:1:1')));
    expect(StyleSheet.flatten(word.props.style).fontSize).toBe(44);
    expect(StyleSheet.flatten(screen.getByText('In the name of').props.style).fontSize).toBe(24);
    const tile = StyleSheet.flatten(screen.getByTestId('lesson-segment').props.style);
    expect(tile.borderWidth).toBeUndefined();
    expect(tile.backgroundColor).toBeTruthy();
    expect(tile.borderRadius).toBe(18);
  });

  it('back and next sit in a floating dock, back a round 52 point button', async () => {
    given(teach({ index: 1, canPrev: true }));
    await show(<QuranLessonScreen lessonId="l1" onClose={jest.fn()} />);
    expect(screen.getByTestId('lesson-dock')).toBeTruthy();
    const back = StyleSheet.flatten(screen.getByRole('button', { name: learnText.lessonBackOneStep }).props.style);
    expect(back.width).toBe(52);
    expect(back.height).toBe(52);
  });

  it.each([false, true])('learned words read at 4.5:1 on the card (dark %s)', (dark) => {
    const j = palette('lapis', dark);
    expect(contrastRatio(j.ink, j.card)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(j.goldText, j.card)).toBeGreaterThanOrEqual(4.5);
  });
});
