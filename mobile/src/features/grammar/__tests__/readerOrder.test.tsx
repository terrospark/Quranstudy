import { fireEvent, render, screen, within } from '@testing-library/react-native';
import ar from '../../../../../shared/strings/ar.json';
import en from '../../../../../shared/strings/en.json';
import ha from '../../../../../shared/strings/ha.json';
import { copy } from '../../../copy';
import { useLearner } from '../../../state/learner';
import { CHAPTERS, chapterFor } from '../chapters';
import { arabicWords, shapes } from '../content/check';
import { NOTICE } from '../content/notice';
import { coverPicture, pictureFor, picturedTexts } from '../content/pictures';
import { CARD_WIDTH, cardsAcross } from '../LookPage';
import { sideBySide } from '../NoticePage';
import { LOOK_MOST, ideaOf, layoutOf, lessonPages, lookPages, pageId, plain, withAgain, type LessonPage } from '../pages';
import { PICTURE_NAMES, pictureLabel } from '../pictures';
import { PictureSpot, spotLabel } from '../PictureSpot';
import { PRACTICE, practiceFor, type Drill } from '../practice';
import { RouteChapterScreen } from '../RouteChapter';
import { useRoute, type Place } from '../routeStore';
import { ROUTE } from '../route';
import { speak } from '../speak';
import { storyOf } from '../story';
import { clipFor } from '../voice';

jest.mock('expo-router', () => ({ router: { back: jest.fn(), canGoBack: () => true, replace: jest.fn(), push: jest.fn() } }));
jest.mock('../speak', () => ({ speak: jest.fn(), stopSpeaking: jest.fn(), warm: jest.fn() }));
jest.mock('../../../haptics', () => ({ haptics: { success: jest.fn(), select: jest.fn() } }));
jest.mock('../shuffle', () => ({ ...jest.requireActual('../shuffle'), newVisit: () => 0 }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../../../api/queries', () => ({ ...jest.requireActual('../../../api/queries'), useActiveLearnerId: () => 'L1', useVerseByKey: () => ({ data: undefined, isError: false, refetch: jest.fn() }) }));

/** Every rung after the letters: Levels 1, 2 and 3. */
const READERS = ROUTE.filter((w) => !w.id.startsWith('g-')).map((w) => w.id);
const indexOf = (rung: string, id: string) => lessonPages(rung).findIndex((p) => pageId(p) === id);
const openAt = async (rung: string, id: string) => {
  await render(<RouteChapterScreen waypointId={rung} />);
  await fireEvent.press(screen.getByTestId(`bead-${indexOf(rung, id)}`));
  expect(screen.getByTestId(`lesson-page-${id}`)).toBeTruthy();
};

beforeEach(() => {
  useLearner.setState({ learnerId: null });
  useRoute.setState({ done: {}, places: {} });
  jest.clearAllMocks();
});

describe('the page order of Levels 1 to 3 (ADR 0030, ADR 0033)', () => {
  it('is look, talk, notice, practise, read, and only then the note and the word list', () => {
    for (const id of READERS) {
      const kinds = lessonPages(id).map((p) => p.kind).join(',');
      expect([id, kinds]).toEqual([
        id,
        expect.stringMatching(
          /^cover,(look,)*(example,)*(notice,)?(drill,)*(put,)*(correct,)?(drill,)*(story,)?note,(ending,)?(words,)?(listen,)?(hear,)?(family,)?(quranWords,)?(ayah,)?finish$/,
        ),
      ]);
    }
  });

  it('is the order of all 89 rungs after the letters', () => {
    expect(READERS).toHaveLength(24 + 31 + 34);
    for (const id of READERS) expect([id, layoutOf(id)]).toEqual([id, 2]);
  });

  it('leaves the letters as they were', () => {
    const others = CHAPTERS.filter((c) => c.id.startsWith('g-'));
    expect(others).toHaveLength(10);
    for (const c of others) {
      const kinds = lessonPages(c.id).map((p) => p.kind);
      expect(layoutOf(c.id)).toBe(1);
      expect(kinds.filter((k) => k === 'look' || k === 'notice' || k === 'note')).toEqual([]);
      expect(kinds.filter((k) => k === 'teach')).toHaveLength(c.teach.length);
    }
  });

  it('shares the words out over look pages, those with a picture first, at most four a page and none left alone', () => {
    for (const id of READERS) {
      const words = chapterFor(id)!.words;
      const pages = lessonPages(id).flatMap((p) => (p.kind === 'look' ? [p.words] : []));
      const seen = words.filter((w) => pictureFor(w.ar) !== null);
      expect(pages.flat()).toEqual([...seen, ...words.filter((w) => !seen.includes(w))]);
      for (const p of pages) expect(p.length).toBeLessThanOrEqual(LOOK_MOST);
      if (words.length > 1) for (const p of pages) expect([id, p.length > 1]).toEqual([id, true]);
    }
    expect(lookPages([])).toEqual([]);
  });

  it('puts a missed question back among the questions, before the story and the note', () => {
    for (const id of READERS) {
      const missed = practiceFor(id)[0].id;
      const pages = withAgain(lessonPages(id), [missed]);
      const again = pages.findIndex((p) => p.kind === 'drill' && p.again);
      expect(again).toBeGreaterThan(0);
      expect(again).toBeLessThan(pages.findIndex((p) => p.kind === 'note'));
    }
  });
});

/** The Arabic a Learner has to understand on a page; what a page itself teaches comes back as `teaches`. */
function onPage(p: LessonPage, id: string): { needs: readonly string[]; teaches: readonly string[] } {
  const line = (d: Drill) => {
    const right = d.optionsAr ? d.options[d.answer] : '';
    return d.ar?.includes('ـــ') ? d.ar.replace('ـــ', right) : `${d.ar ?? ''} ${right}`;
  };
  if (p.kind === 'look') return { needs: [], teaches: p.words.map((w) => w.ar) };
  if (p.kind === 'example') return { needs: [p.example.ar], teaches: [] };
  if (p.kind === 'notice') return { needs: p.notice.words.map((w) => w.ar), teaches: [] };
  if (p.kind === 'drill') return { needs: [line(p.drill)], teaches: [] };
  if (p.kind === 'put') return { needs: [p.task.ar], teaches: [] };
  if (p.kind === 'story') return { needs: storyOf(id)!.map((l) => l.ar), teaches: [] };
  if (p.kind === 'note') return { needs: [], teaches: chapterFor(id)!.teach };
  if (p.kind === 'teach') return { needs: [], teaches: [p.text] };
  if (p.kind === 'words') return { needs: [], teaches: p.words.map((w) => w.ar) };
  return { needs: [], teaches: [] };
}

/** Every word a page after the letters asks for before any page has shown it, walking the ladder page by page. */
function tooSoon(pagesOf: (id: string) => LessonPage[]): string[] {
  const known = new Set<string>();
  const out: string[] = [];
  for (const { id } of ROUTE) {
    for (const p of pagesOf(id)) {
      const { needs, teaches } = onPage(p, id);
      if (!id.startsWith('g-'))
        for (const w of needs.flatMap(arabicWords)) if (!shapes(w).some((f) => known.has(f))) out.push(`${id} ${pageId(p)} ${w}`);
      for (const w of teaches.flatMap(arabicWords)) shapes(w).forEach((f) => known.add(f));
    }
  }
  return out;
}

describe('no word before the page that shows it', () => {
  it('holds on every page of Levels 1 to 3, in the order the pages are turned', () => {
    expect(tooSoon((id) => lessonPages(id))).toEqual([]);
  });

  it('would notice a rung whose words came after its sentences', () => {
    expect(tooSoon((id) => lessonPages(id).filter((p) => p.kind !== 'look')).length).toBeGreaterThan(20);
  });
});

describe('a place kept on the phone', () => {
  const keep = (rung: string, place: Place) => useRoute.setState({ places: { L1: { [rung]: place } } });
  const first = practiceFor('b1-02')[0].id;

  it('from the old order opens at the cover and asks every question afresh, as its ids may now hold others', async () => {
    keep('b1-02', { visit: 0, at: 6, picks: { [first]: false } });
    await render(<RouteChapterScreen waypointId="b1-02" />);
    expect(screen.getByTestId('lesson-page-cover')).toBeTruthy();
    expect(useRoute.getState().places.L1?.['b1-02']).toBeUndefined();
    // No old miss brings back a question this Learner has not been asked.
    expect(screen.getByTestId('beads').props.accessibilityValue).toEqual({ text: copy.chapterPageOf(1, lessonPages('b1-02').length) });
    await fireEvent.press(screen.getByTestId(`bead-${lessonPages('b1-02').length - 1}`));
    expect(screen.queryByTestId('finish-untried')).not.toBeNull();
  });

  it('from this order opens where it was left', async () => {
    keep('b1-02', { visit: 0, at: 3, picks: { [first]: false }, layout: 2 });
    await render(<RouteChapterScreen waypointId="b1-02" />);
    expect(screen.getByTestId(`lesson-page-${pageId(lessonPages('b1-02')[3])}`)).toBeTruthy();
    // The missed question is still asked once more.
    expect(screen.getByTestId('beads').props.accessibilityValue).toEqual({ text: copy.chapterPageOf(4, lessonPages('b1-02').length + 1) });
  });

  it('from the old order of Levels 2 and 3 opens at the cover too', async () => {
    keep('b2-01', { visit: 0, at: 3, picks: { [practiceFor('b2-01')[0].id]: false } });
    await render(<RouteChapterScreen waypointId="b2-01" />);
    expect(screen.getByTestId('lesson-page-cover')).toBeTruthy();
    expect(useRoute.getState().places.L1?.['b2-01']).toBeUndefined();
  });

  it('in the letters opens where it was left, and is kept as it always was', async () => {
    keep('g-01', { visit: 0, at: 3, picks: {} });
    await render(<RouteChapterScreen waypointId="g-01" />);
    expect(screen.getByTestId(`lesson-page-${pageId(lessonPages('g-01')[3])}`)).toBeTruthy();
    expect(useRoute.getState().places.L1['g-01']).toEqual({ visit: 0, at: 3, picks: {} });
  });

  it('is forgotten at the cover when nothing was answered, and at the end', async () => {
    keep('b1-02', { visit: 0, at: 6, picks: {} });
    await render(<RouteChapterScreen waypointId="b1-02" />);
    expect(useRoute.getState().places.L1?.['b1-02']).toBeUndefined();
  });
});

describe('the look page', () => {
  it('opens a meaning on a tap and says the word; a word with no picture has its meaning from the start', async () => {
    const words = chapterFor('b1-01')!.words.slice(0, 13);
    const pictured = words.find((w) => pictureFor(w.ar))!;
    const bare = words.find((w) => !pictureFor(w.ar))!;
    const at = (ar: string) => {
      const pages = lessonPages('b1-01').flatMap((p) => (p.kind === 'look' ? [p] : []));
      const page = pages.find((p) => p.words.some((w) => w.ar === ar))!;
      return { page: `look-${page.n}`, i: page.words.findIndex((w) => w.ar === ar) };
    };
    const one = at(pictured.ar);
    await openAt('b1-01', one.page);
    const card = () => screen.getByTestId(`look-card-${one.i}`);
    expect(card().props.accessibilityLabel).toBe(`${pictured.ar}, ${spotLabel(pictureFor(pictured.ar)!)}`);
    expect(card().props.accessibilityState).toMatchObject({ expanded: false });
    expect(screen.queryByTestId(`look-en-${one.i}`)).toBeNull();
    await fireEvent.press(card());
    expect(screen.getByTestId(`look-en-${one.i}`)).toHaveTextContent(plain(pictured.en));
    expect(speak).toHaveBeenLastCalledWith(clipFor(pictured.ar));
    const two = at(bare.ar);
    await fireEvent.press(screen.getByTestId(`bead-${indexOf('b1-01', two.page)}`));
    expect(screen.getByTestId(`look-en-${two.i}`)).toHaveTextContent(plain(bare.en));
  });

  it('lays the cards from the right, one across when large text meets a small phone', () => {
    expect(cardsAcross(320, 2)).toBe(1);
    expect(cardsAcross(320, 1)).toBe(2);
    expect(cardsAcross(1024, 1)).toBe(4);
    // The cards and the 10-point gaps between them fit: 239 points inside the page at 320, about 660 at 760.
    for (const [across, room] of [[2, 239], [4, 660]] as const) {
      expect((across * parseFloat(CARD_WIDTH[across]) * room) / 100 + (across - 1) * 10).toBeLessThanOrEqual(room);
    }
  });

  it('has every picture belong to a line of the lessons and be described in words', () => {
    const lines = new Set(CHAPTERS.flatMap((c) => [...c.words, ...c.examples].map((x) => x.ar.normalize('NFC'))));
    expect(picturedTexts().filter((t) => !lines.has(t))).toEqual([]);
    // Every drawing has words of its own in every language, and no two say the same.
    for (const all of [en, ar, ha] as unknown as Record<string, string>[]) {
      const said = PICTURE_NAMES.map((n) => all[`picture${n[0].toUpperCase()}${n.slice(1)}`]);
      expect(said.every((s) => s?.length > 5)).toBe(true);
      expect(new Set(said).size).toBe(said.length);
    }
    for (const id of READERS) expect([id, coverPicture(id) !== null]).toEqual([id, true]);
    expect(coverPicture('b1-99')).toBeNull();
  });

  it('says how many and how far, and keeps many inside the square', async () => {
    expect(spotLabel({ name: 'pen', count: 3 })).toBe(copy.pictureCount(pictureLabel('pen'), 3));
    expect(spotLabel({ name: 'star', place: 'far' })).toBe(copy.pictureAway(pictureLabel('star')));
    for (let count = 1; count <= 10; count++) {
      const shown = await render(<PictureSpot use={{ name: 'pen', count }} size={92} />);
      const drawn = screen.getAllByTestId('picture-pen', { includeHiddenElements: true });
      expect(drawn).toHaveLength(count);
      const across = count > 9 ? 4 : count > 4 ? 3 : count > 1 ? 2 : 1;
      expect(Math.ceil(count / across)).toBeLessThanOrEqual(across);
      await shown.unmount();
    }
  });

  it('draws no person for a man’s name', () => {
    for (const name of ['مُحَمَّدٌ', 'بِلَالٌ', 'زَيْدٌ', 'أَحْمَدُ', 'عُمَرُ', 'فَاطِمَةُ']) expect([name, pictureFor(name)]).toEqual([name, null]);
    for (const t of picturedTexts()) expect(t).not.toMatch(/مُحَمَّد|أَحْمَد|بِلَال|عُمَر|فَاطِمَة/);
  });
});

describe('the notice page', () => {
  it('has three words and one place that is the answer, only where the page order has a notice page', () => {
    for (const [id, n] of Object.entries(NOTICE)) {
      expect(layoutOf(id)).toBe(2);
      expect(n.words).toHaveLength(3);
      expect(n.also?.[n.place]).toBeUndefined();
    }
  });

  it('shows the place whichever is tapped, never says wrong, and keeps no answer', async () => {
    await openAt('b1-06', 'notice');
    expect(screen.queryByTestId('notice-lit-0')).toBeNull();
    expect(screen.queryByTestId('notice-next')).toBeNull();
    await fireEvent.press(screen.getByTestId('notice-start'));
    for (const i of [0, 1, 2]) expect(screen.getByTestId(`notice-lit-${i}`)).toBeTruthy();
    expect(screen.getByTestId('notice-reply')).toHaveTextContent(copy.noticeLook(copy.noticeEnd));
    expect(screen.getByTestId('notice-shares').props.accessibilityLabel).toBe(plain(NOTICE['b1-06'].shares));
    expect(useRoute.getState().places.L1['b1-06'].picks).toEqual({});
    await fireEvent.press(screen.getByTestId('notice-next'));
    expect(screen.queryByTestId('chapter-notice')).toBeNull();
  });

  it('grants another place where the words really are alike', async () => {
    await openAt('b1-04a', 'notice');
    await fireEvent.press(screen.getByTestId('notice-start'));
    expect(screen.getByTestId('notice-reply').props.accessibilityLabel).toBe(plain(NOTICE['b1-04a'].also!.start!));
  });

  it('stands the words one under another when they would not fit side by side', () => {
    expect(sideBySide(['سَيَّارَةٌ'], 390, 1)).toBe(true);
    expect(sideBySide(['سَيَّارَةٌ'], 320, 1)).toBe(false);
    expect(sideBySide(['سَيَّارَةٌ'], 390, 2)).toBe(false);
    expect(sideBySide(['فِي الْبَيْتِ'], 390, 1)).toBe(false);
  });
});

describe('the note', () => {
  it('opens from every page before it and says exactly what its own page says', async () => {
    const pages = lessonPages('b1-06');
    const note = pages.findIndex((p) => p.kind === 'note');
    const teach = chapterFor('b1-06')!.teach.map(plain);
    await render(<RouteChapterScreen waypointId="b1-06" />);
    for (let i = 0; i < pages.length; i++) {
      if (i > 0) await fireEvent.press(screen.getByTestId(`bead-${i}`));
      expect([pageId(pages[i]), screen.queryByTestId('note-open') !== null]).toEqual([pageId(pages[i]), i < note]);
    }
    await fireEvent.press(screen.getByTestId('bead-1'));
    await fireEvent.press(screen.getByTestId('note-open'));
    const sheet = within(screen.getByTestId('note-sheet'));
    expect(sheet.getAllByTestId('teach-text').map((t) => t.props.accessibilityLabel)).toEqual(teach);
    expect(sheet.getByTestId('note-not-quran')).toHaveTextContent(new RegExp(copy.chapterNotQuran));
    await fireEvent.press(screen.getByTestId('note-close'));
    expect(screen.queryByTestId('note-sheet')).toBeNull();
    // The page underneath is the one it was opened from.
    expect(screen.getByTestId('lesson-page-' + pageId(pages[1]))).toBeTruthy();
    await fireEvent.press(screen.getByTestId(`bead-${note}`));
    expect(screen.getAllByTestId('teach-text').map((t) => t.props.accessibilityLabel)).toEqual(teach);
  });
});

describe('a question missed in Level 1', () => {
  const d = PRACTICE['b1-02'][0];
  const miss = async () => {
    await openAt('b1-02', `drill-${d.id}`);
    await fireEvent.press(screen.getByTestId(`drill-option-${(d.answer + 1) % d.options.length}`));
  };

  it('shows the answer and the reason at once, and the way on', async () => {
    await miss();
    expect(screen.getByTestId(`drill-option-${d.answer}`).props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByTestId('drill-try')).toHaveTextContent(new RegExp(copy.drillAnswerShown));
    expect(screen.getByTestId('drill-why')).not.toHaveTextContent(new RegExp(copy.routePracticeRight));
    expect(useRoute.getState().places.L1['b1-02'].picks).toEqual({ [d.id]: false });
    // A tap on the shown answer afterwards does not turn the miss into a right answer.
    await fireEvent.press(screen.getByTestId(`drill-option-${d.answer}`));
    expect(useRoute.getState().places.L1['b1-02'].picks).toEqual({ [d.id]: false });
    await fireEvent.press(screen.getByTestId('drill-next'));
    expect(screen.queryByTestId(`lesson-page-drill-${d.id}`)).toBeNull();
  });

  it('opens the note at the idea it tests, and leaves the question where it was', async () => {
    await miss();
    await fireEvent.press(screen.getByTestId('drill-idea'));
    const idea = within(screen.getByTestId('note-focus')).getByTestId('teach-text');
    expect(idea.props.accessibilityLabel).toBe(plain(chapterFor('b1-02')!.teach[ideaOf('b1-02', d.id)!]));
    await fireEvent.press(screen.getByTestId('note-close'));
    expect(screen.getByTestId('drill-why')).toBeTruthy();
  });
});
