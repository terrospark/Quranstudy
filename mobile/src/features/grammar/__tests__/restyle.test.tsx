import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { StepShelf } from '../ladder/StepShelf';
import { lessonPages, pageId, type LessonPage } from '../pages';
import { levelRungs } from '../route';
import { RouteChapterScreen } from '../RouteChapter';
import { useLearner } from '../../../state/learner';
import { useRoute } from '../routeStore';

jest.mock('expo-router', () => ({ router: { back: jest.fn(), canGoBack: () => true, replace: jest.fn(), push: jest.fn() } }));
jest.mock('../speak', () => ({ speak: jest.fn(), stopSpeaking: jest.fn(), warm: jest.fn() }));
jest.mock('../../../haptics', () => ({ haptics: { success: jest.fn(), select: jest.fn() } }));
jest.mock('../shuffle', () => ({ ...jest.requireActual('../shuffle'), newVisit: () => 0 }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../../../api/queries', () => ({ ...jest.requireActual('../../../api/queries'), useActiveLearnerId: () => 'L1' }));

const RUNG = 'b1-06';
const pages = lessonPages(RUNG);
const open = (page: LessonPage) => fireEvent.press(screen.getByTestId(`bead-${pages.findIndex((p) => pageId(p) === pageId(page))}`));
const fill = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style).backgroundColor;

beforeEach(() => {
  useLearner.setState({ learnerId: null });
  useRoute.setState({ done: {}, places: {} });
  jest.clearAllMocks();
});

describe('the shelf of steps', () => {
  it('opens any step, and says which are done without calling any locked', async () => {
    const rungs = levelRungs(1);
    await render(<StepShelf level={1} done={[rungs[0].id]} nextId={rungs[1].id} />);
    const [first, second, third] = rungs.map((w) => (screen.queryByTestId(`shelf-${w.id}`)));
    expect(first!.props.accessibilityLabel).not.toBe(second!.props.accessibilityLabel);
    expect(third!.props.accessibilityState?.disabled).toBeFalsy();
    await fireEvent.press(third!);
    expect(router.push).toHaveBeenCalledWith(`/practice/grammar-chapter?wp=${rungs[2].id}`);
  });

  it('starts one step back from the next one, and never runs past the end of the level', async () => {
    const rungs = levelRungs(1);
    const view = await render(<StepShelf level={1} done={[]} nextId={rungs[5].id} />);
    expect(screen.queryByTestId(`shelf-${rungs[3].id}`)).toBeNull();
    expect(screen.getByTestId(`shelf-${rungs[4].id}`)).toBeTruthy();
    const last = rungs[rungs.length - 1].id;
    await view.rerender(<StepShelf level={1} done={[]} nextId={last} />);
    expect(screen.getByTestId(`shelf-${last}`)).toBeTruthy();
    expect(screen.getAllByTestId(/^shelf-/)).toHaveLength(12);
  });
});

describe('a question with a picture', () => {
  it('shows the picture only once it is answered, so it never gives the answer away', async () => {
    const page = pages.find((p) => p.kind === 'drill')!;
    const drill = page.kind === 'drill' ? page.drill : null!;
    await render(<RouteChapterScreen waypointId={RUNG} />);
    await open(page);
    expect(screen.queryByTestId('drill-picture', { includeHiddenElements: true })).toBeNull();
    for (let i = 0; i < drill.options.length && !screen.queryByTestId('drill-next'); i += 1) {
      await fireEvent.press(screen.getByTestId(`drill-option-${i}`));
    }
    expect(screen.getByTestId('drill-picture', { includeHiddenElements: true })).toBeTruthy();
  });
});

describe('the way on', () => {
  it('is one filled button: the page button steps back where the page has its own', async () => {
    await render(<RouteChapterScreen waypointId={RUNG} />);
    expect(fill('page-next')).toBeTruthy();
    await open(pages.find((p) => p.kind === 'drill')!);
    expect(fill('page-next')).toBeUndefined();
    await open(pages.find((p) => p.kind === 'example')!);
    expect(fill('page-next')).toBeTruthy();
  });
});
