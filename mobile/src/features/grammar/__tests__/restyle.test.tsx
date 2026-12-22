import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { StepShelf } from '../ladder/StepShelf';
import { copy } from '../../../copy';
import { lessonPages, pageId, soundOnly, type LessonPage } from '../pages';
import { levelRungs, stepAfter } from '../route';
import { partNames, stretches } from '../sections';
import { RouteChapterScreen } from '../RouteChapter';
import { useLearner } from '../../../state/learner';
import { useRoute } from '../routeStore';
import { brandCanDraw } from '../../../theme/type';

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
  const ways = () => ['page-next', 'drill-next'].filter((id) => screen.queryByTestId(id) !== null);

  it('is one button at the bottom: a quiet Skip before the answer, the filled Next after it', async () => {
    await render(<RouteChapterScreen waypointId={RUNG} />);
    expect(fill('page-next')).toBeTruthy();
    const at = pages.findIndex((p) => p.kind === 'drill');
    const page = pages[at];
    const drill = page.kind === 'drill' ? page.drill : null!;
    await open(page);
    expect(ways()).toEqual(['page-next']);
    expect(screen.getByTestId('page-next')).toHaveTextContent(copy.chapterPageSkip);
    expect(fill('page-next')).toBeUndefined();
    await fireEvent.press(screen.getByTestId(`drill-option-${drill.answer}`));
    expect(ways()).toEqual(['drill-next']);
    expect(screen.getByTestId('drill-next')).toHaveTextContent(copy.routePracticeNext);
    expect(fill('drill-next')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('drill-next'));
    expect(screen.getByTestId(`lesson-page-${pageId(pages[at + 1])}`)).toBeTruthy();
    expect(screen.queryByTestId('drill-next')).toBeNull();
  });

  it('goes on to the next step from the last page, which names it', async () => {
    const next = stepAfter(RUNG)!;
    await render(<RouteChapterScreen waypointId={RUNG} />);
    await open(pages[pages.length - 1]);
    expect(screen.queryByTestId('page-next')).toBeNull();
    expect(screen.getByTestId('finish-next-point')).toHaveTextContent(new RegExp(next.point.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    await fireEvent.press(screen.getByTestId('chapter-next-step'));
    expect(useRoute.getState().done.L1).toEqual([RUNG]);
  });
});

describe('how far along the lesson is', () => {
  it('groups the pages in a few named parts, in the order they come', () => {
    const names = partNames(pages);
    expect(names.length).toBeGreaterThan(2);
    expect(names.length).toBeLessThan(8);
    expect(new Set(names).size).toBe(names.length);
    const bars = stretches(pages);
    expect(bars).toHaveLength(pages.length);
    for (let i = 1; i < bars.length; i += 1) expect(bars[i] >= bars[i - 1]).toBe(true);
  });

  it('says which part is open beside the step', async () => {
    await render(<RouteChapterScreen waypointId={RUNG} />);
    await open(pages.find((p) => p.kind === 'drill')!);
    expect(screen.getByTestId('chapter-part')).toHaveTextContent(new RegExp(copy.routePractice));
  });
});

describe('an example that is only a sound', () => {
  it('offers the sound, not a meaning', async () => {
    expect(soundOnly('{ba} {ta} {tha}')).toBe(true);
    expect(soundOnly('This is a book.')).toBe(false);
    const letters = lessonPages('g-01');
    await render(<RouteChapterScreen waypointId="g-01" />);
    await fireEvent.press(screen.getByTestId(`bead-${letters.findIndex((p) => p.kind === 'example')}`));
    expect(screen.getByTestId('example-show')).toHaveTextContent(copy.chapterExampleSound);
  });
});

type TextNode = { type: string; props: { style?: unknown }; children: unknown[]; parent: TextNode | null };

/** English words on the screen that no text around them gives a typeface, so the phone would pick its own. */
function unnamedFaces(): string[] {
  const texts = (screen.root?.queryAll((n) => n.type === 'Text') ?? []) as unknown as TextNode[];
  return texts.flatMap((node) => {
    // A direction mark draws nothing, but one beside plain words makes the whole text fall back to the phone's face.
    const own = node.children.filter((c): c is string => typeof c === 'string').join('').replace(/[\u200E\u200F]/g, '');
    if (!/[A-Za-z]/.test(own) || !brandCanDraw(own)) return [];
    for (let p: TextNode | null = node; p; p = p.parent) {
      if (p.type === 'Text' && (StyleSheet.flatten(p.props.style as never) as { fontFamily?: string } | undefined)?.fontFamily) return [];
    }
    return [own];
  });
}

/** The two Quran pages load from the server and are drawn from the Mushaf; their own tests cover them. */
const plainPages = pages.filter((p) => p.kind !== 'quranWords' && p.kind !== 'ayah');

describe('the look of every lesson page', () => {
  it('sets all its English in the app\'s own typefaces, the reason under an answer too', async () => {
    await render(<RouteChapterScreen waypointId={RUNG} />);
    for (const page of plainPages) {
      await open(page);
      if (page.kind === 'drill') {
        await fireEvent.press(screen.getByTestId(`drill-option-${page.drill.answer}`));
        expect(screen.getByTestId('drill-why')).toBeTruthy();
      }
      expect({ page: pageId(page), unnamed: unnamedFaces() }).toEqual({ page: pageId(page), unnamed: [] });
    }
  }, 30_000);

  it('draws one rounded bar for each part, so its ends are right in both directions', async () => {
    await render(<RouteChapterScreen waypointId={RUNG} />);
    expect(screen.getByTestId('beads').children).toHaveLength(new Set(stretches(pages)).size);
    expect(screen.getAllByTestId(/^bead-\d+$/)).toHaveLength(pages.length);
  });

  it('draws the way back as an icon, which turns round in Arabic', async () => {
    await render(<RouteChapterScreen waypointId={RUNG} />);
    expect(screen.getByTestId('page-back')).not.toHaveTextContent(/[‹›]/);
  });
});
