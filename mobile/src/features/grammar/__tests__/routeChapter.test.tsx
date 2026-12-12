import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { copy } from '../../../copy';
import { CHAPTERS, chapterFor } from '../chapters';
import { GrammarRouteScreen } from '../GrammarRoute';
import { PRACTICE, practiceFor } from '../practice';
import { ROUTE, chapterTally, nextChapter } from '../route';
import { RouteChapterScreen } from '../RouteChapter';
import { useRoute } from '../routeStore';

jest.mock('expo-router', () => ({ router: { back: jest.fn(), canGoBack: () => true, replace: jest.fn(), push: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { success: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../../../api/queries', () => ({
  ...jest.requireActual('../../../api/queries'),
  useActiveLearnerId: () => 'L1',
}));

/** Quran-only marks: small high letters, waqf signs, the end-of-ayah sign, Uthmani alif forms. */
const QURAN_ONLY = /[\u06D6-\u06ED\u0670\u0671]/;
/** Any Arabic letter. */
const ARABIC = /[؀-ۿ]/;

beforeEach(() => {
  useRoute.setState({ done: {} });
  jest.clearAllMocks();
});

describe('the Madinah Route chapters', () => {
  it('follows Book 1 in lesson order with stable, unique ids, one chapter each', () => {
    expect(new Set(ROUTE.map((w) => w.id)).size).toBe(ROUTE.length);
    const lessons = ROUTE.map((w) => w.lesson);
    expect([...lessons].sort((a, b) => a - b)).toEqual(lessons);
    expect(CHAPTERS.map((c) => c.id)).toEqual(ROUTE.map((w) => w.id));
    for (const w of ROUTE) expect(chapterFor(w.id)?.teach.length).toBeGreaterThan(0);
  });

  it('keeps Arabic out of the route data and Quran script out of the chapters', () => {
    for (const w of ROUTE) expect(ARABIC.test(w.point)).toBe(false);
    for (const c of CHAPTERS)
      for (const t of [...c.teach, ...c.words.flatMap((x) => [x.ar, x.en]), ...c.examples.flatMap((x) => [x.ar, x.en])])
        expect(QURAN_ONLY.test(t)).toBe(false);
  });

  it('gives every word and example an English meaning, and every chapter but the look-back words and examples', () => {
    for (const c of CHAPTERS) {
      for (const x of [...c.words, ...c.examples]) {
        expect(ARABIC.test(x.ar)).toBe(true);
        expect(x.en.trim()).not.toBe('');
        expect(ARABIC.test(x.en)).toBe(false);
      }
      if (c.id !== 'b1-21') {
        expect(c.words.length).toBeGreaterThan(0);
        expect(c.examples.length).toBeGreaterThan(0);
      }
    }
  });

  it('tallies chapters done and suggests the first not done', () => {
    expect(chapterTally([])).toEqual({ done: 0, total: ROUTE.length });
    expect(nextChapter([])?.id).toBe('b1-01');
    expect(nextChapter(['b1-01'])?.id).toBe('b1-02');
    expect(chapterTally(['b1-01', 'nope'])).toEqual({ done: 1, total: ROUTE.length });
    expect(nextChapter(ROUTE.map((w) => w.id))).toBeNull();
  });
});

describe('Madinah practice data', () => {
  const all = Object.values(PRACTICE).flat();

  it('belongs to real route lessons, with stable unique ids', () => {
    const ids = new Set(ROUTE.map((w) => w.id));
    for (const wp of Object.keys(PRACTICE)) expect(ids.has(wp)).toBe(true);
    expect(new Set(all.map((d) => d.id)).size).toBe(all.length);
    for (const [wp, drills] of Object.entries(PRACTICE)) drills.forEach((d, i) => expect(d.id).toBe(`${wp}.${i + 1}`));
  });

  it('has one right answer per drill, inside the options, with no repeated option', () => {
    for (const d of all) {
      expect(d.answer).toBeGreaterThanOrEqual(0);
      expect(d.answer).toBeLessThan(d.options.length);
      expect(new Set(d.options).size).toBe(d.options.length);
      if (d.ar?.includes('ـــ')) expect(d.optionsAr).toBe(true);
    }
  });

  it('does not always put the right answer first', () => {
    expect(new Set(all.map((d) => d.answer)).size).toBeGreaterThan(1);
  });

  it('holds no Quran script (practice Arabic is plain, never Uthmani)', () => {
    for (const d of all) for (const t of [d.ar ?? '', ...d.options]) expect(QURAN_ONLY.test(t)).toBe(false);
  });

  it('gives every chapter practice; the look-back asks the first question of each earlier chapter', () => {
    for (const w of ROUTE) expect(practiceFor(w.id).length).toBeGreaterThan(0);
    const review = ROUTE.find((w) => w.review)!;
    const earlier = ROUTE.slice(0, ROUTE.indexOf(review)).filter((w) => PRACTICE[w.id]?.length);
    expect(practiceFor(review.id).map((d) => d.id)).toEqual(earlier.map((w) => PRACTICE[w.id][0].id));
  });
});

describe('RouteChapterScreen', () => {
  it('teaches, lists words and examples labelled not Quran, then practises', async () => {
    const c = chapterFor('b1-02')!;
    await render(<RouteChapterScreen waypointId="b1-02" />);
    expect(screen.getByTestId('chapter-teach')).toHaveTextContent(c.teach.join(''));
    expect(screen.getByTestId('chapter-words')).toHaveTextContent(new RegExp(c.words[0].en));
    expect(screen.getByTestId('chapter-examples')).toHaveTextContent(new RegExp(c.examples[0].en.replace('?', '\\?')));
    expect(screen.getByTestId('chapter-not-quran')).toHaveTextContent(copy.chapterNotQuran);
    expect(screen.queryByTestId('chapter-lang-note')).toBeNull();
  });

  it('says try another on a miss, explains on the right pick, then moves on', async () => {
    const [d1, d2] = practiceFor('b1-02');
    await render(<RouteChapterScreen waypointId="b1-02" />);
    const wrong = d1.options.findIndex((_, i) => i !== d1.answer);
    await fireEvent.press(screen.getByTestId(`drill-option-${wrong}`));
    expect(screen.getByTestId('drill-try')).toBeTruthy();
    expect(screen.queryByTestId('drill-next')).toBeNull();
    await fireEvent.press(screen.getByTestId(`drill-option-${d1.answer}`));
    expect(screen.getByTestId('drill-why')).toHaveTextContent(new RegExp(copy.routePracticeRight));
    await fireEvent.press(screen.getByTestId('drill-next'));
    expect(screen.getByTestId(`drill-${d2.id}`)).toBeTruthy();
  });

  it('fills the gap, and the last drill marks the chapter done and goes back', async () => {
    const drills = practiceFor('b1-14');
    await render(<RouteChapterScreen waypointId="b1-14" />);
    const d = drills[0];
    expect(screen.getByTestId('drill-sentence')).toHaveTextContent(d.ar!);
    await fireEvent.press(screen.getByTestId(`drill-option-${d.answer}`));
    expect(screen.getByTestId('drill-sentence')).toHaveTextContent(d.ar!.replace('ـــ', d.options[d.answer]));
    for (let i = 0; i < drills.length; i++) {
      if (i > 0) await fireEvent.press(screen.getByTestId(`drill-option-${drills[i].answer}`));
      await fireEvent.press(screen.getByTestId('drill-next'));
    }
    expect(useRoute.getState().done.L1).toEqual(['b1-14']);
    expect(router.back).toHaveBeenCalled();
  });

  it('can be marked done without practising, and then says so', async () => {
    await render(<RouteChapterScreen waypointId="b1-03" />);
    await fireEvent.press(screen.getByTestId('chapter-mark-done'));
    expect(useRoute.getState().done.L1).toEqual(['b1-03']);
    expect(screen.getByTestId('chapter-done')).toHaveTextContent(copy.chapterIsDone);
  });

  it('says so for an unknown chapter', async () => {
    await render(<RouteChapterScreen waypointId="nope" />);
    expect(screen.getByText(copy.grammarTopicMissing)).toBeTruthy();
  });
});

describe('GrammarRouteScreen', () => {
  it('lists every chapter, marks done ones, tallies, and opens a chapter', async () => {
    useRoute.setState({ done: { L1: ['b1-01'] } });
    await render(<GrammarRouteScreen />);
    expect(screen.getByTestId('route-tally')).toHaveTextContent(copy.grammarRouteFound(1, ROUTE.length));
    for (const w of ROUTE) expect(screen.getByTestId(`route-${w.id}`)).toBeTruthy();
    expect(screen.getByTestId('route-b1-01').props.accessibilityLabel).toMatch(copy.grammarRouteFoundMark);
    expect(screen.getByTestId('route-b1-02').props.accessibilityLabel).toMatch(copy.grammarRouteNotFound);
    await fireEvent.press(screen.getByTestId('route-b1-02'));
    expect(router.push).toHaveBeenCalledWith('/practice/grammar-chapter?wp=b1-02');
  });
});

describe('the ending-fall card in the chapters', () => {
  it('shows in the chapters on al- and “in”, and nowhere else', async () => {
    const { unmount } = await render(<RouteChapterScreen waypointId="b1-04a" />);
    expect(screen.getByTestId('ending-fall')).toBeTruthy();
    await unmount();
    await render(<RouteChapterScreen waypointId="b1-01" />);
    expect(screen.queryByTestId('ending-fall')).toBeNull();
  });
});
