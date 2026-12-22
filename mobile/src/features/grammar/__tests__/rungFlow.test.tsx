import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { lessonPages, meetingFor, pageId, withAgain } from '../pages';
import { practiceFor } from '../practice';
import { ROUTE, stepAfter } from '../route';
import { RouteChapterScreen } from '../RouteChapter';
import { useLearner } from '../../../state/learner';
import { useRoute } from '../routeStore';

jest.mock('expo-router', () => ({ router: { back: jest.fn(), canGoBack: () => true, replace: jest.fn(), push: jest.fn() } }));
jest.mock('../speak', () => ({ speak: jest.fn(), stopSpeaking: jest.fn(), warm: jest.fn() }));
jest.mock('../../../haptics', () => ({ haptics: { success: jest.fn(), select: jest.fn() } }));
jest.mock('../shuffle', () => ({ ...jest.requireActual('../shuffle'), newVisit: () => 0 }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../../../api/queries', () => ({ ...jest.requireActual('../../../api/queries'), useActiveLearnerId: () => 'L1' }));

const RUNG = 'b1-02';
/** A rung above Level 1, which still asks for a guess first. */
const HIGHER = 'b2-01';
const open = async (id: string) => fireEvent.press(screen.getByTestId(`bead-${lessonPages(RUNG).findIndex((p) => pageId(p) === id)}`));

beforeEach(() => {
  useLearner.setState({ learnerId: null });
  useRoute.setState({ done: {}, places: {} });
  jest.clearAllMocks();
});

describe('a rung that asks before it explains', () => {
  it('shows the meaning after one guess, right or wrong, and never says it was wrong', async () => {
    const meeting = meetingFor(HIGHER)!;
    await render(<RouteChapterScreen waypointId={HIGHER} />);
    await fireEvent.press(screen.getByTestId(`bead-${lessonPages(HIGHER).findIndex((p) => p.kind === 'meet')}`));
    expect(screen.queryByTestId('meet-next')).toBeNull();
    await fireEvent.press(screen.getByTestId(`meet-option-${(meeting.answer + 1) % meeting.options.length}`));
    expect(screen.getByTestId(`meet-option-${meeting.answer}`).props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.queryByTestId('drill-try')).toBeNull();
    await fireEvent.press(screen.getByTestId('meet-next'));
    expect(screen.queryByTestId('chapter-meet')).toBeNull();
  });
});

describe('putting a line together', () => {
  it('keeps a wrong tile where it is, and opens the way on once the line is whole', async () => {
    const page = lessonPages(RUNG).find((p) => p.kind === 'put')!;
    const task = page.kind === 'put' ? page.task : null!;
    await render(<RouteChapterScreen waypointId={RUNG} />);
    await open(pageId(page));
    const tile = (i: number) => screen.getByTestId(`put-tile-${i}`);
    const text = (i: number) => String(tile(i).props.accessibilityLabel).split(', ')[0];
    const used = new Set<number>();
    const find = (want: string) => task.parts.findIndex((_, i) => !used.has(i) && text(i) === want);
    const wrong = task.parts.findIndex((_, i) => text(i) !== task.parts[0]);
    expect(screen.getByTestId('put-speak')).toBeTruthy();
    await fireEvent.press(tile(wrong));
    expect(screen.getByTestId('put-line')).toHaveTextContent('…');
    expect(screen.queryByTestId('put-next')).toBeNull();
    for (const part of task.parts) {
      const i = find(part);
      used.add(i);
      await fireEvent.press(tile(i));
      // Heard before and after, not between: then it is remembered and not copied.
      expect(screen.queryByTestId('put-speak') !== null).toBe(used.size === task.parts.length);
    }
    expect(screen.getByTestId('put-line')).toHaveTextContent(task.ar);
    expect(screen.getByTestId('put-next')).toBeTruthy();
  });
});

describe('a question that was missed', () => {
  it('comes back before the end, and the last page names it', async () => {
    const d = practiceFor(RUNG)[0];
    await render(<RouteChapterScreen waypointId={RUNG} />);
    await open(`drill-${d.id}`);
    await fireEvent.press(screen.getByTestId(`drill-option-${(d.answer + 1) % d.options.length}`));
    await fireEvent.press(screen.getByTestId(`drill-option-${d.answer}`));
    const pages = withAgain(lessonPages(RUNG), [d.id]);
    const again = pages.findIndex((p) => pageId(p) === `again-${d.id}`);
    // With the other questions, before the story and the note that closes the lesson.
    expect(pages[again - 1].kind).toBe('drill');
    expect(pages.slice(again + 1).map((p) => p.kind).join(',')).toMatch(/^story,note,words,(listen,)?quranWords,ayah,finish$/);
    await fireEvent.press(screen.getByTestId(`bead-${again}`));
    expect(screen.getByTestId(`lesson-page-again-${d.id}`)).toBeTruthy();
    await fireEvent.press(screen.getByTestId(`bead-${pages.length - 1}`));
    await fireEvent.press(screen.getByTestId(`finish-missed-${d.id}`));
    expect(screen.getByTestId(`lesson-page-drill-${d.id}`)).toBeTruthy();
  });

  it('is told apart from a question never answered', async () => {
    await render(<RouteChapterScreen waypointId={RUNG} />);
    await open('finish');
    expect(screen.queryByTestId('finish-missed')).toBeNull();
    expect(screen.queryByTestId('finish-all-right')).toBeNull();
    await fireEvent.press(screen.getByTestId('finish-try'));
    expect(screen.getByTestId('drill-prompt')).toBeTruthy();
  });
});

describe('leaving and going on', () => {
  it('opens a rung left halfway where it was left', async () => {
    const view = await render(<RouteChapterScreen waypointId={RUNG} />);
    await open('example-1');
    await view.unmount();
    await render(<RouteChapterScreen waypointId={RUNG} />);
    expect(screen.getByTestId('lesson-page-example-1')).toBeTruthy();
  });

  it('remembers what was answered, right and wrong', async () => {
    const d = practiceFor(RUNG)[0];
    const view = await render(<RouteChapterScreen waypointId={RUNG} />);
    await open(`drill-${d.id}`);
    await fireEvent.press(screen.getByTestId(`drill-option-${(d.answer + 1) % d.options.length}`));
    await fireEvent.press(screen.getByTestId(`drill-option-${d.answer}`));
    await view.unmount();
    await render(<RouteChapterScreen waypointId={RUNG} />);
    const pages = withAgain(lessonPages(RUNG), [d.id]);
    await fireEvent.press(screen.getByTestId(`bead-${pages.length - 1}`));
    expect(screen.getByTestId(`finish-missed-${d.id}`)).toBeTruthy();
  });

  it('is one control for a screen reader, swiped up and down to turn the page', async () => {
    await render(<RouteChapterScreen waypointId={RUNG} />);
    const turn = (actionName: string) => fireEvent(screen.getByTestId('beads'), 'accessibilityAction', { nativeEvent: { actionName } });
    await turn('increment');
    expect(screen.getByTestId(`lesson-page-${pageId(lessonPages(RUNG)[1])}`)).toBeTruthy();
    await turn('decrement');
    await turn('decrement');
    expect(screen.getByTestId(`lesson-page-${pageId(lessonPages(RUNG)[0])}`)).toBeTruthy();
  });

  it('forgets the place once the last page is reached', async () => {
    await render(<RouteChapterScreen waypointId={RUNG} />);
    await open('example-1');
    await open('finish');
    expect(useRoute.getState().places.L1?.[RUNG]).toBeUndefined();
  });

  it('marks the rung done and goes on to the next', async () => {
    await render(<RouteChapterScreen waypointId={RUNG} />);
    await open('finish');
    await fireEvent.press(screen.getByTestId('chapter-next-step'));
    expect(useRoute.getState().done.L1).toEqual([RUNG]);
    expect(router.replace).toHaveBeenCalledWith(`/practice/grammar-chapter?wp=${stepAfter(RUNG)!.id}`);
  });

  it('has no next step at the top of the ladder', () => {
    expect(stepAfter(ROUTE[ROUTE.length - 1].id)).toBeNull();
    expect(stepAfter('nowhere')).toBeNull();
  });
});
