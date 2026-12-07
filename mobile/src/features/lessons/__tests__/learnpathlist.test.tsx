import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { copy } from '../../../copy';
import type { QuranLessonCurriculum } from '../../../api/quranLessons';
import { learnPath } from '../learnPath';
import { LearnPathList } from '../LearnPathList';
import { LearnPathListSwift } from '../swift/LearnPathListSwift';
import { nextLessonLine, stageLine } from '../learnText';
import type { LearnPathView } from '../useLearnPath';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));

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

describe.each([
  ['native', LearnPathList],
  ['SwiftUI', LearnPathListSwift],
])('Learn path (%s)', (_name, List) => {
  it('counts stages and lessons from the path, not from a typed sentence', async () => {
    await render(<List view={ready()} topicCount={13} />);
    expect(screen.getByText(copy.learnIntro(2, 3))).toBeTruthy();
  });

  it('opens Words and Grammar from two tiles', async () => {
    await render(<List view={ready()} topicCount={13} />);
    expect(screen.getByText(copy.learnGrammarTileSub(13))).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${copy.learnWordsTile}`) }));
    expect(router.push).toHaveBeenLastCalledWith('/practice/vocabulary');
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${copy.learnGrammarTile}`) }));
    expect(router.push).toHaveBeenLastCalledWith('/practice/grammar');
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

  it('says nothing about topics until the count is known', async () => {
    await render(<List view={ready()} topicCount={null} />);
    expect(screen.queryByText(/topic/)).toBeNull();
    expect(screen.getByRole('button', { name: copy.learnGrammarTile })).toBeTruthy();
  });

  it('shows each stage with its number, title, coverage when present and progress', async () => {
    await render(<List view={ready(['a'])} topicCount={13} />);
    expect(screen.getByText(stageLine(1, 'About half of all words'))).toBeTruthy();
    expect(screen.getByText('Foundations')).toBeTruthy();
    expect(screen.getByText(copy.stageProgress(1, 2))).toBeTruthy();
    expect(screen.getByText(copy.stageNumber(2))).toBeTruthy();
    expect(screen.getByText('Building')).toBeTruthy();
    expect(screen.getByText(copy.stageProgress(0, 1))).toBeTruthy();
  });

  it('makes the next lesson a card with its Arabic title, minutes and a start button', async () => {
    await render(<List view={ready()} topicCount={13} />);
    expect(screen.getByText(nextLessonLine(copy.startHere, 4))).toBeTruthy();
    expect(screen.getByText('عنوان a')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.startLesson }));
    expect(router.push).toHaveBeenLastCalledWith('/practice/lesson?id=a');
  });

  it('calls it Next once a lesson is done, and leaves out minutes and Arabic the lesson lacks', async () => {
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

  it('puts the course line above the Words and Grammar tiles', async () => {
    await render(<List view={ready()} topicCount={13} />);
    const json = JSON.stringify(screen.toJSON());
    expect(json.indexOf(copy.learnIntro(2, 3))).toBeLessThan(json.indexOf(copy.learnWordsTile));
  });

  it('has no next card when every lesson is complete', async () => {
    await render(<List view={ready(['a', 'b', 'c'])} topicCount={13} />);
    expect(screen.queryByText(copy.lessonNext)).toBeNull();
    expect(screen.queryByText(copy.startHere)).toBeNull();
    expect(screen.queryByRole('button', { name: copy.startLesson })).toBeNull();
    expect(screen.getAllByText(copy.stageDone)).toHaveLength(2);
  });

  it('keeps the tiles and offers a retry when lessons fail to load', async () => {
    await render(<List view={{ status: 'error', path: null, progressKnown: true, dueCount: 0, retry }} topicCount={13} />);
    expect(screen.getByRole('button', { name: new RegExp(`^${copy.learnWordsTile}`) })).toBeTruthy();
    expect(screen.getByText(copy.learnNoLessons)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.retry }));
    expect(retry).toHaveBeenCalledTimes(1);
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

  it('shows the reviews row only when something is due', async () => {
    const first = await render(<List view={ready()} topicCount={13} />);
    expect(screen.queryByText(copy.reviewAndStrengthen)).toBeNull();
    await first.unmount();
    await render(<List view={ready([], 7)} topicCount={13} />);
    await fireEvent.press(screen.getByRole('button', { name: `${copy.reviewAndStrengthen}, ${copy.dueCount(7)}` }));
    expect(router.push).toHaveBeenLastCalledWith('/practice/length?mode=review');
  });
});
