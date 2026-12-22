import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { copy } from '../../../copy';
import type { QuranLessonCurriculum } from '../../../api/quranLessons';
import { learnPath } from '../learnPath';
import { LearnPathList, LearnStages } from '../LearnPathList';
import { LearnPathListSwift, LearnStagesSwift } from '../swift/LearnPathListSwift';
import { litText, nextLessonLine } from '../learnText';
import type { LearnPathView } from '../useLearnPath';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));
// The home's mushaf page: no verses yet, so it shows its skeleton; its own tests cover the page.
jest.mock('../../../api/queries', () => ({ useVersesByPage: () => ({ data: undefined, isError: false }) }));
jest.mock('../../reader/qcfFont', () => ({ useQcfPageFont: () => null, useHoldForQcfFont: () => true }));

const lesson = (id: string, stage: number, order: number, extra: object = {}) => ({
  id,
  stage,
  order,
  title: `Lesson ${id}`,
  arabicTitle: `عنوان ${id}`,
  subtitle: '',
  estimatedMinutes: 4,
  teach: [],
  practice: [],
  ...extra,
});
// As an older API answered, and as a phone may still hold it: with coverage claims and typed Arabic titles.
const curriculum = {
  version: 1,
  stages: [
    { stage: 1, title: 'Foundations', coverageLabel: 'About half of all words', description: '' },
    { stage: 2, title: 'Building', coverageLabel: '', description: '' },
  ],
  lessons: [lesson('a', 1, 1), lesson('b', 1, 2), lesson('c', 2, 1, { estimatedMinutes: 0, arabicTitle: '' })],
} as unknown as QuranLessonCurriculum;

const retry = jest.fn();
const ready = (completed: string[] = [], dueCount = 0): LearnPathView => ({
  status: 'ready',
  progressKnown: true,
  path: learnPath(curriculum, new Set(completed)),
  dueCount,
  retry,
});

beforeEach(() => jest.clearAllMocks());

const NativeStages = ({ view }: { view: LearnPathView; topicCount?: number | null }) => <LearnStages view={view} />;
const SwiftStages = ({ view }: { view: LearnPathView; topicCount?: number | null }) => <LearnStagesSwift view={view} />;

describe.each([
  ['native', NativeStages],
  ['SwiftUI', SwiftStages],
])('The whole path (%s)', (_name, List) => {
  it('counts stages and lessons from the path, not from a typed sentence', async () => {
    await render(<List view={ready()} topicCount={13} />);
    expect(screen.getByText(copy.learnIntro(2, 3))).toBeTruthy();
  });

  it('numbers each stage and each lesson in a circle, as the prototype draws the path', async () => {
    await render(<List view={ready(['a'])} topicCount={13} />);
    expect(screen.getByTestId('stage-1')).toBeTruthy();
    expect(screen.getByTestId('stage-2')).toBeTruthy();
    expect(screen.getAllByTestId('stage-number', { includeHiddenElements: true })).toHaveLength(2);
    // Every stage lists its lessons; the next one (b) is its stage's hero card instead of a row.
    expect(screen.getAllByTestId('lesson-number', { includeHiddenElements: true })).toHaveLength(2);
    expect(screen.getByTestId('next-lesson')).toBeTruthy();
  });

  it('shows each stage with its number, title and progress, and no claim about the Quran', async () => {
    await render(<List view={ready(['a'])} topicCount={13} />);
    expect(screen.getByText(copy.stageNumber(1))).toBeTruthy();
    expect(screen.queryByText(/half of all words/)).toBeNull();
    expect(screen.getByText('Foundations')).toBeTruthy();
    expect(screen.getByText(copy.stageProgress(1, 2))).toBeTruthy();
    expect(screen.getByText(copy.stageNumber(2))).toBeTruthy();
    expect(screen.getByText('Building')).toBeTruthy();
    expect(screen.getByText(copy.stageProgress(0, 1))).toBeTruthy();
  });

  it('calls it Next once a lesson is done, and leaves out minutes the lesson lacks', async () => {
    await render(<List view={ready(['a', 'b'])} topicCount={13} />);
    expect(screen.getByText(copy.lessonNext)).toBeTruthy();
    expect(screen.queryByText(new RegExp(copy.startHere))).toBeNull();
    expect(screen.queryByText(/minute/)).toBeNull();
    expect(screen.getByText(copy.stageDone)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.startLesson }));
    expect(router.push).toHaveBeenLastCalledWith('/practice/lesson?id=c');
  });

  it('lists the other lessons as rows that open the same lesson route', async () => {
    await render(<List view={ready(['a'])} topicCount={13} />);
    await fireEvent.press(screen.getByRole('button', { name: `Lesson a, ${copy.lessonDone}` }));
    expect(router.push).toHaveBeenLastCalledWith('/practice/lesson?id=a');
    await fireEvent.press(screen.getByRole('button', { name: 'Lesson c' }));
    expect(router.push).toHaveBeenLastCalledWith('/practice/lesson?id=c');
  });

  it('shows every stage open, with a plain count and no fold or bar, and leads the current stage with the next lesson', async () => {
    await render(<List view={ready(['a'])} topicCount={13} />);
    expect(screen.queryByRole('button', { name: new RegExp(copy.stageShowLessons) })).toBeNull();
    expect(screen.queryByRole('button', { name: new RegExp(copy.stageHideLessons) })).toBeNull();
    expect(screen.queryByTestId('stage-bar-1')).toBeNull();
    expect(screen.getByRole('button', { name: 'Lesson c' })).toBeTruthy();
    expect(screen.getByLabelText(copy.stageProgressBar(1, 2))).toBeTruthy();
    expect(within(screen.getByTestId('stage-1')).getByTestId('next-lesson')).toBeTruthy();
    expect(within(screen.getByTestId('stage-2')).queryByTestId('next-lesson')).toBeNull();
    // The next lesson is the card, not also a row.
    expect(screen.queryByRole('button', { name: `Lesson b, ${copy.lessonNext}` })).toBeNull();
  });

  it('has no next card when every lesson is complete', async () => {
    await render(<List view={ready(['a', 'b', 'c'])} topicCount={13} />);
    expect(screen.queryByText(copy.lessonNext)).toBeNull();
    expect(screen.queryByText(copy.startHere)).toBeNull();
    expect(screen.queryByRole('button', { name: copy.startLesson })).toBeNull();
    expect(screen.getAllByText(copy.stageDone)).toHaveLength(2);
  });

  it('when progress could not load it shows no counts, says so and offers a retry', async () => {
    await render(<List view={{ ...ready(), progressKnown: false }} topicCount={13} />);
    expect(screen.queryByText(copy.stageProgress(0, 2))).toBeNull();
    expect(screen.queryByText(copy.stageProgress(0, 1))).toBeNull();
    expect(screen.getByText(copy.learnProgressError)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.retry }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Foundations')).toBeTruthy();
  });

});

describe.each([
  ['native', LearnPathList],
  ['SwiftUI', LearnPathListSwift],
])('Learn home (%s)', (_name, Home) => {
  it('leads with the mushaf page, then the next lesson, then practice, then the way into the whole path', async () => {
    await render(<Home view={ready(['a'], 3)} topicCount={13} />);
    const json = JSON.stringify(screen.toJSON());
    const at = (needle: string) => json.indexOf(needle);
    expect(at('lit-page')).toBeGreaterThanOrEqual(0);
    expect(at('lit-page')).toBeLessThan(at('next-lesson'));
    expect(at('next-lesson')).toBeLessThan(at(copy.reviewAndStrengthen));
    expect(at(copy.reviewAndStrengthen)).toBeLessThan(at(copy.learnWordsTile));
    expect(at(copy.learnWordsTile)).toBeLessThan(at(litText.wholePath));
  });

  it('keeps the stage list off the home', async () => {
    await render(<Home view={ready(['a'])} topicCount={13} />);
    expect(screen.queryByTestId('stage-1')).toBeNull();
    expect(screen.queryByText(copy.learnIntro(2, 3))).toBeNull();
  });

  it('opens the whole path from one row that says how far along the learner is', async () => {
    await render(<Home view={ready(['a'])} topicCount={13} />);
    await fireEvent.press(screen.getByRole('button', { name: `${litText.wholePath}, ${litText.barLabel(1, 3)}` }));
    expect(router.push).toHaveBeenLastCalledWith('/learn-path');
  });

  it('opens Words and Grammar from two tiles', async () => {
    await render(<Home view={ready()} topicCount={13} />);
    expect(screen.getByText(copy.learnGrammarTileSub(13))).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${copy.learnWordsTile}`) }));
    expect(router.push).toHaveBeenLastCalledWith('/practice/vocabulary');
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${copy.learnGrammarTile}`) }));
    expect(router.push).toHaveBeenLastCalledWith('/practice/grammar');
  });

  it('says nothing about topics until the count is known', async () => {
    await render(<Home view={ready()} topicCount={null} />);
    expect(screen.queryByText(/topic/)).toBeNull();
    expect(screen.getByRole('button', { name: copy.learnGrammarTile })).toBeTruthy();
  });

  it('makes the next lesson a card with its minutes and a start button, and no typed Arabic', async () => {
    await render(<Home view={ready()} topicCount={13} />);
    expect(screen.getByText(nextLessonLine(copy.startHere, 4))).toBeTruthy();
    expect(screen.queryByText(/عنوان/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: copy.startLesson }));
    expect(router.push).toHaveBeenLastCalledWith('/practice/lesson?id=a');
  });

  it('never says how much of the Quran a lesson opens, even from an older answer', async () => {
    const withCoverage = {
      ...curriculum,
      lessons: curriculum.lessons.map((l, i) => ({ ...l, coveragePercent: [12, 22, 32][i] })),
    } as unknown as QuranLessonCurriculum;
    await render(<Home view={{ ...ready(), path: learnPath(withCoverage, new Set(['a'])) }} topicCount={13} />);
    expect(screen.getByTestId('next-lesson')).toBeTruthy();
    expect(screen.queryByText(/%|٪/)).toBeNull();
  });

  it('has no next card when every lesson is complete', async () => {
    await render(<Home view={ready(['a', 'b', 'c'])} topicCount={13} />);
    expect(screen.queryByRole('button', { name: copy.startLesson })).toBeNull();
  });

  it('keeps the tiles and offers a retry when lessons fail to load', async () => {
    await render(<Home view={{ status: 'error', path: null, progressKnown: true, dueCount: 0, retry }} topicCount={13} />);
    expect(screen.getByRole('button', { name: new RegExp(`^${copy.learnWordsTile}`) })).toBeTruthy();
    expect(screen.getByText(copy.learnNoLessons)).toBeTruthy();
    expect(screen.queryByText(litText.wholePath)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: copy.retry }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('when progress could not load it says so, offers a retry and claims no count', async () => {
    await render(<Home view={{ ...ready(['a']), progressKnown: false }} topicCount={13} />);
    expect(screen.getByText(copy.learnProgressError)).toBeTruthy();
    expect(screen.queryByText(litText.barLabel(1, 3))).toBeNull();
  });

  it('shows the reviews row only when something is due', async () => {
    const first = await render(<Home view={ready()} topicCount={13} />);
    expect(screen.queryByText(copy.reviewAndStrengthen)).toBeNull();
    await first.unmount();
    await render(<Home view={ready([], 7)} topicCount={13} />);
    await fireEvent.press(screen.getByRole('button', { name: `${copy.reviewAndStrengthen}, ${copy.dueCount(7)}` }));
    expect(router.push).toHaveBeenLastCalledWith('/practice/length?mode=review');
  });
});
