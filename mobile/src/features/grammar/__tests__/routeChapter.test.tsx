import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { copy } from '../../../copy';
import { CHAPTERS, chapterFor } from '../chapters';
import { GrammarRouteScreen } from '../GrammarRoute';
import { lessonPages, pageId, plain, splitRuns } from '../pages';
import { PRACTICE, practiceFor } from '../practice';
import { LEVELS, ROUTE, chapterTally, levelRungs, nextChapter } from '../route';
import { RouteChapterScreen } from '../RouteChapter';
import { useLearner } from '../../../state/learner';
import { useRoute } from '../routeStore';
import { speak, stopSpeaking, warm } from '../speak';
import { clipFor } from '../voice';
import { readBy } from '../voice';

jest.mock('expo-router', () => ({ router: { back: jest.fn(), canGoBack: () => true, replace: jest.fn(), push: jest.fn() } }));
jest.mock('../speak', () => ({ speak: jest.fn(), stopSpeaking: jest.fn(), warm: jest.fn() }));
// Visit 0 keeps every question's options where the course data has them, so a test can name a place.
jest.mock('../shuffle', () => ({ ...jest.requireActual('../shuffle'), newVisit: () => 0 }));
jest.mock('../../../haptics', () => ({ haptics: { success: jest.fn(), select: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../../../api/queries', () => ({
  ...jest.requireActual('../../../api/queries'),
  useActiveLearnerId: () => mockActive.id,
  // The ayah page has its own test; here it only has to stand in its place while it loads.
  useVerseByKey: () => ({ data: undefined, isError: false, refetch: jest.fn() }),
}));
/** The Learner the server knows of; null stands for no signal and nothing cached. */
const mockActive: { id: string | null } = { id: 'L1' };

/** Quran-only marks: small high letters, waqf signs, the end-of-ayah sign, Uthmani alif forms. */
const QURAN_ONLY = /[\u06D6-\u06ED\u0670\u0671]/;
/** Any Arabic letter. */
const ARABIC = /[؀-ۿ]/;

beforeEach(() => {
  mockActive.id = 'L1';
  useLearner.setState({ learnerId: null });
  useRoute.setState({ done: {}, places: {} });
  jest.clearAllMocks();
});

const GROUND = levelRungs(0).map((w) => w.id);

describe('the Arabic Ladder chapters', () => {
  it('climbs level by level in lesson order with stable, unique ids, one chapter each', () => {
    expect(new Set(ROUTE.map((w) => w.id)).size).toBe(ROUTE.length);
    const levels = ROUTE.map((w) => w.level);
    expect([...levels].sort((a, b) => a - b)).toEqual(levels);
    for (const level of LEVELS) {
      const lessons = levelRungs(level.id).map((w) => w.lesson);
      expect([...lessons].sort((a, b) => a - b)).toEqual(lessons);
    }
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
    expect(nextChapter([])?.id).toBe('g-01');
    expect(nextChapter(GROUND)?.id).toBe('b1-01');
    expect(nextChapter([...GROUND, 'b1-01'])?.id).toBe('b1-02');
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
    const level = levelRungs(review.level);
    const earlier = level.slice(0, level.indexOf(review)).filter((w) => PRACTICE[w.id]?.length);
    expect(practiceFor(review.id).map((d) => d.id)).toEqual(earlier.map((w) => PRACTICE[w.id][0].id));
  });
});

/** Opens the page with this id by tapping its bead. */
async function openPage(waypointId: string, id: string) {
  const i = lessonPages(waypointId).findIndex((p) => pageId(p) === id);
  expect(i).toBeGreaterThanOrEqual(0);
  await fireEvent.press(screen.getByTestId(`bead-${i}`));
  expect(screen.getByTestId(`lesson-page-${id}`)).toBeTruthy();
}

describe('RouteChapterScreen, a book of pages', () => {
  it('opens on the cover, one page at a time, labelled not Quran', async () => {
    const pages = lessonPages('b1-02');
    await render(<RouteChapterScreen waypointId="b1-02" />);
    expect(screen.getByTestId('lesson-page-cover')).toBeTruthy();
    expect(screen.getByTestId('beads').props.accessibilityValue).toEqual({ text: copy.chapterPageOf(1, pages.length) });
    expect(screen.queryByTestId('chapter-teach')).toBeNull();
    expect(screen.getByTestId('chapter-not-quran')).toHaveTextContent({ people: copy.chapterFooterPeople, mixed: copy.chapterFooterMixed, ai: copy.chapterFooter }[readBy('b1-02')]);
    for (let i = 0; i < pages.length; i++) expect(screen.getByTestId(`bead-${i}`)).toBeTruthy();
  });

  it('turns forward and back with the page buttons, and stops at the ends', async () => {
    const c = chapterFor('g-01')!;
    await render(<RouteChapterScreen waypointId="g-01" />);
    expect(screen.getByTestId('page-back').props.accessibilityState).toMatchObject({ disabled: true });
    for (const id of ['teach-0', 'words']) {
      await fireEvent.press(screen.getByTestId('page-next'));
      expect(screen.getByTestId(`lesson-page-${id}`)).toBeTruthy();
    }
    await fireEvent.press(screen.getByTestId('page-back'));
    expect(screen.getByTestId('teach-text').props.accessibilityLabel).toBe(plain(c.teach[0]));
    await fireEvent.press(screen.getByTestId('page-back'));
    expect(screen.getByTestId('lesson-page-cover')).toBeTruthy();
    await openPage('g-01', 'finish');
    expect(screen.queryByTestId('page-next')).toBeNull();
  });

  it('sets the Arabic inside an explanation apart from the English', async () => {
    const pages = lessonPages('g-01');
    const n = pages.findIndex((p) => p.kind === 'teach' && ARABIC.test(p.text));
    expect(n).toBeGreaterThan(0);
    await render(<RouteChapterScreen waypointId="g-01" />);
    await fireEvent.press(screen.getByTestId(`bead-${n}`));
    expect(screen.getAllByTestId('teach-arabic').length).toBeGreaterThan(0);
  });

  it('turns word tiles over to their meaning and counts them', async () => {
    const c = chapterFor('b1-02')!;
    await render(<RouteChapterScreen waypointId="b1-02" />);
    await openPage('b1-02', 'words');
    expect(screen.getByTestId('words-turned')).toHaveTextContent(copy.chapterWordsTurned(0, c.words.length));
    await fireEvent.press(screen.getByTestId('word-tile-0'));
    expect(screen.getByTestId('word-en-0')).toHaveTextContent(c.words[0].en);
    expect(screen.getByTestId('word-tile-0').props.accessibilityLabel).toBe(`${c.words[0].ar}, ${c.words[0].en}`);
    for (let i = 1; i < c.words.length; i++) await fireEvent.press(screen.getByTestId(`word-tile-${i}`));
    expect(screen.getByTestId('words-turned')).toHaveTextContent(copy.chapterWordsAll);
  });

  it('shows an example in Arabic first and its meaning on a tap', async () => {
    const e = chapterFor('b1-02')!.examples[0];
    await render(<RouteChapterScreen waypointId="b1-02" />);
    await openPage('b1-02', 'example-0');
    expect(screen.getByTestId('example-ar')).toHaveTextContent(e.ar);
    expect(screen.queryByTestId('example-en')).toBeNull();
    await fireEvent.press(screen.getByTestId('example-show'));
    expect(screen.getByTestId('example-en')).toHaveTextContent(e.en);
  });

  it('says try another on a miss, explains on the right pick, then turns to the next page', async () => {
    const [d1] = practiceFor('g-01');
    const ids = lessonPages('g-01').map(pageId);
    const after = ids[ids.indexOf(`drill-${d1.id}`) + 1];
    await render(<RouteChapterScreen waypointId="g-01" />);
    await openPage('g-01', `drill-${d1.id}`);
    const wrong = d1.options.findIndex((_, i) => i !== d1.answer);
    await fireEvent.press(screen.getByTestId(`drill-option-${wrong}`));
    expect(screen.getByTestId('drill-try')).toBeTruthy();
    expect(screen.queryByTestId('drill-next')).toBeNull();
    await fireEvent.press(screen.getByTestId(`drill-option-${d1.answer}`));
    expect(screen.getByTestId('drill-why')).toHaveTextContent(new RegExp(copy.routePracticeRight));
    await fireEvent.press(screen.getByTestId('drill-next'));
    expect(screen.getByTestId(`lesson-page-${after}`)).toBeTruthy();
  });

  it('gives a question that holds Arabic a line tall enough for its marks, so none is cut off', async () => {
    const { StyleSheet } = jest.requireActual('react-native');
    const withAr = practiceFor('b1-03').find((d) => d.id.startsWith('b1-03') && splitRuns(d.prompt).some((r) => r.ar))!;
    await render(<RouteChapterScreen waypointId="b1-03" />);
    await openPage('b1-03', `drill-${withAr.id}`);
    expect(StyleSheet.flatten(screen.getByTestId('drill-prompt').props.style).lineHeight).toBeGreaterThanOrEqual(22 * 2.04);
    // Lesson text: the Arabic words and the English around them share one line height, at least the Arabic face's own line, 2.04 times its size.
    await openPage('b1-03', 'note');
    const ar = StyleSheet.flatten(screen.getAllByText(/[\u0621-\u064a]/)[0].props.style);
    expect(ar.lineHeight).toBeGreaterThanOrEqual(ar.fontSize * 2.04);
  });

  it('fills the gap; after the last question the sentence page marks the chapter done and goes back', async () => {
    const drills = practiceFor('b1-14');
    await render(<RouteChapterScreen waypointId="b1-14" />);
    await openPage('b1-14', `drill-${drills[0].id}`);
    const d = drills[0];
    expect(screen.getByTestId('drill-sentence')).toHaveTextContent(d.ar!);
    await fireEvent.press(screen.getByTestId(`drill-option-${d.answer}`));
    expect(screen.getByTestId('drill-sentence')).toHaveTextContent(d.ar!.replace('ـــ', d.options[d.answer]));
    for (const x of drills) {
      await openPage('b1-14', `drill-${x.id}`);
      if (x !== d) await fireEvent.press(screen.getByTestId(`drill-option-${x.answer}`));
      await fireEvent.press(screen.getByTestId('drill-next'));
    }
    await openPage('b1-14', 'finish');
    expect(screen.getByTestId('finish-all-right')).toBeTruthy();
    expect(screen.getByTestId('route-sentence')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('chapter-mark-done'));
    expect(useRoute.getState().done.L1).toEqual(['b1-14']);
    expect(router.back).toHaveBeenCalled();
  });

  it('keeps a chapter finished offline for the Learner last chosen on this phone', async () => {
    mockActive.id = null;
    useLearner.setState({ learnerId: 'L7' });
    const pages = lessonPages('b1-01');
    await render(<RouteChapterScreen waypointId="b1-01" />);
    await fireEvent.press(screen.getByTestId(`bead-${pages.length - 1}`));
    await fireEvent.press(screen.getByTestId('chapter-mark-done'));
    expect(useRoute.getState().done).toEqual({ L7: ['b1-01'] });
  });

  it('offers no done mark when no Learner is known, only the way back', async () => {
    mockActive.id = null;
    const pages = lessonPages('b1-01');
    await render(<RouteChapterScreen waypointId="b1-01" />);
    await fireEvent.press(screen.getByTestId(`bead-${pages.length - 1}`));
    expect(screen.queryByTestId('chapter-mark-done')).toBeNull();
    expect(screen.queryByTestId('chapter-done')).toBeNull();
    await fireEvent.press(screen.getByTestId('chapter-back-route'));
    expect(useRoute.getState().done).toEqual({});
  });

  it('can be marked done without practising, and then says so', async () => {
    await render(<RouteChapterScreen waypointId="b1-03" />);
    await openPage('b1-03', 'finish');
    await fireEvent.press(screen.getByTestId('chapter-mark-done'));
    expect(useRoute.getState().done.L1).toEqual(['b1-03']);
    expect(screen.getByTestId('chapter-done')).toHaveTextContent(copy.chapterIsDone);
    await fireEvent.press(screen.getByTestId('chapter-back-route'));
    expect(router.back).toHaveBeenCalledTimes(2);
  });

  it('says so for an unknown chapter', async () => {
    await render(<RouteChapterScreen waypointId="nope" />);
    expect(screen.getByText(copy.grammarTopicMissing)).toBeTruthy();
  });
});

describe('GrammarRouteScreen', () => {
  it('lists every chapter, marks done ones, tallies, and opens a chapter', async () => {
    useRoute.setState({ done: { L1: [...GROUND, 'b1-01'] } });
    await render(<GrammarRouteScreen />);
    expect(screen.getByTestId('route-tally')).toHaveTextContent(copy.grammarRouteFound(GROUND.length + 1, ROUTE.length));
    for (const w of levelRungs(1)) expect(screen.getByTestId(`route-${w.id}`)).toBeTruthy();
    expect(screen.getByTestId('route-b1-01').props.accessibilityLabel).toMatch(copy.grammarRouteFoundMark);
    expect(screen.getByTestId('route-b1-02').props.accessibilityLabel).toMatch(copy.grammarRouteNotFound);
    await fireEvent.press(screen.getByTestId('route-b1-02'));
    expect(router.push).toHaveBeenCalledWith('/practice/grammar-chapter?wp=b1-02');
  });
});

describe('the ending-fall card in the chapters', () => {
  it('shows in the chapters on al- and “in”, and nowhere else', async () => {
    await render(<RouteChapterScreen waypointId="b1-04a" />);
    await openPage('b1-04a', 'ending');
    expect(screen.getByTestId('ending-fall')).toBeTruthy();
    expect(lessonPages('b1-01').some((p) => p.kind === 'ending')).toBe(false);
  });
});

describe('spoken Arabic in a chapter (ADR 0021)', () => {
  it('reads a word tile and an example aloud from their own clips', async () => {
    const c = chapterFor('b1-01')!;
    await render(<RouteChapterScreen waypointId="b1-01" />);
    await openPage('b1-01', 'words');
    // The page's clips are loaded before any tap, so the tap does not wait for a file.
    expect(warm).toHaveBeenCalledWith(clipFor(c.words[0].ar));
    await fireEvent.press(screen.getByTestId('word-speak-0'));
    expect(speak).toHaveBeenLastCalledWith(clipFor(c.words[0].ar));
    await openPage('b1-01', 'example-0');
    await fireEvent.press(screen.getByTestId('example-speak'));
    expect(speak).toHaveBeenLastCalledWith(clipFor(c.examples[0].ar));
  });

  it('reads a voiced phrase of an explanation aloud when it is tapped, and draws its line under the Arabic only', async () => {
    const pages = lessonPages('g-07');
    const n = pages.findIndex((p) => p.kind === 'teach' && splitRuns(p.text).some((r) => r.ar && clipFor(r.text) !== null));
    expect(n).toBeGreaterThan(0);
    const page = pages[n];
    if (page.kind !== 'teach') return;
    const arabic = splitRuns(page.text).filter((r) => r.ar);
    const at = arabic.findIndex((r) => clipFor(r.text) !== null);
    await render(<RouteChapterScreen waypointId="g-07" />);
    await fireEvent.press(screen.getByTestId(`bead-${n}`));
    const phrases = screen.getAllByTestId('teach-arabic');
    expect(phrases).toHaveLength(arabic.length);
    await fireEvent.press(phrases[at]);
    expect(speak).toHaveBeenLastCalledWith(clipFor(arabic[at].text));
    // One line per word of each voiced phrase, inside that word's own box: never under the English.
    const words = arabic.filter((r) => clipFor(r.text) !== null).reduce((sum, r) => sum + r.text.trim().split(/\s+/).length, 0);
    expect(screen.getAllByTestId('teach-line')).toHaveLength(words);
    expect(screen.getByTestId('teach-text').props.accessibilityLabel).toBe(plain(page.text));
    // No text-engine underline anywhere on the page: the lines are views under the Arabic words.
    expect(JSON.stringify(screen.toJSON())).not.toContain('textDecorationLine');
    // Every character of the explanation is still on the page.
    expect(screen.getByTestId('chapter-teach')).toHaveTextContent(new RegExp(arabic[at].text.split(/\s+/)[0]));
  });

  it('shows a vowel mark in a chip of its own, with its name inside and not repeated after it', async () => {
    const at = chapterFor('b2-05')!.teach.findIndex((t) => t.includes('(damma)'));
    expect(at).toBeGreaterThanOrEqual(0);
    await render(<RouteChapterScreen waypointId="b2-05" />);
    await openPage('b2-05', 'note');
    const idea = within(screen.getAllByTestId('teach-text')[at]);
    const chips = idea.getAllByTestId('teach-mark');
    expect(chips).toHaveLength(2);
    expect(chips[0]).toHaveTextContent(/damma/);
    expect(chips[1]).toHaveTextContent(/fatha/);
    expect(screen.getAllByTestId('teach-text')[at]).not.toHaveTextContent(/\(damma\)|\(fatha\)/);
    // A chip has a fixed height below the line height, so it cannot reach the lines around it.
    expect(chips[0].props.style).toEqual(expect.arrayContaining([expect.objectContaining({ height: 30 })]));
  });

  it('draws a sound in English letters as a tile, apart from the words of the sentence', async () => {
    const pages = lessonPages('g-06');
    const n = pages.findIndex((p) => p.kind === 'teach' && p.text.includes('the vowel {i}'));
    await render(<RouteChapterScreen waypointId="g-06" />);
    await fireEvent.press(screen.getByTestId(`bead-${n}`));
    const tiles = screen.getAllByTestId('teach-sound');
    expect(tiles.map((t) => t.props.children.props.children)).toEqual(['ba', 'i', 'bi']);
    expect(tiles[0].props.style).toEqual(expect.arrayContaining([expect.objectContaining({ height: 30 })]));
    // The screen reader hears the sentence without the braces.
    expect(screen.getByTestId('teach-text').props.accessibilityLabel).toMatch(/is the vowel i, and is called kasra/);
    expect(JSON.stringify(screen.getByTestId('teach-text').props.accessibilityLabel)).not.toMatch(/[{}]/);
  });

  it('stops the voice and lets go of its clips when the lesson closes', async () => {
    const view = await render(<RouteChapterScreen waypointId="b1-01" />);
    await view.unmount();
    expect(stopSpeaking).toHaveBeenLastCalledWith(true);
  });

  it('plays a word on the listening page; a wrong pick fades, the right one moves on', async () => {
    const pages = lessonPages('b1-01');
    const page = pages.find((p) => p.kind === 'listen');
    expect(page).toBeTruthy();
    if (page?.kind !== 'listen') return;
    await render(<RouteChapterScreen waypointId="b1-01" />);
    await openPage('b1-01', 'listen');
    const round = page.rounds[0];
    expect(speak).toHaveBeenLastCalledWith(clipFor(round.word.ar));
    (speak as jest.Mock).mockClear();
    await fireEvent.press(screen.getByTestId('listen-play'));
    expect(speak).toHaveBeenCalledWith(clipFor(round.word.ar));
    const wrong = round.answer === 0 ? 1 : 0;
    await fireEvent.press(screen.getByTestId(`listen-option-${wrong}`));
    expect(screen.getByTestId('listen-feedback')).toHaveTextContent(copy.listenTry);
    expect(screen.queryByTestId('listen-next')).toBeNull();
    await fireEvent.press(screen.getByTestId(`listen-option-${round.answer}`));
    expect(screen.getByTestId('listen-feedback')).toHaveTextContent(copy.listenRight);
    await fireEvent.press(screen.getByTestId('listen-next'));
    expect(screen.getByTestId('chapter-listen')).toHaveTextContent(copy.listenOf(2, page.rounds.length), { exact: false });
  });

  it('gives every chapter with three voiced words a listening page', () => {
    for (const c of CHAPTERS) {
      const voiced = new Set(c.words.map((w) => w.ar).filter((a) => clipFor(a) !== null)).size;
      expect(lessonPages(c.id).some((p) => p.kind === 'listen')).toBe(voiced >= 3);
    }
  });
});
