import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { page3Passage, page3Verses } from '../../../../test-utils/page3';
import { mushafInkPad, mushafInkPadY } from '../../../reader/mushafLayout';
import { getMushafStyle } from '../../../reader/mushafStyles';
import type { ReciteWord, ReciteWordState } from '../../useReciteSession';
import { cellText } from '../cellText';
import { RecitePage, type RecitePageProps } from '../RecitePage';
import { recitePageModel } from '../recitePageModel';

jest.mock('../cellText', () => ({ cellText: jest.fn((glyph: string | null, text: string, font: boolean) => (font && glyph ? glyph : text)) }));

const passage = page3Passage(8, 12);
const model = recitePageModel(page3Verses, 3, passage);
const flat = passage.ayat.flatMap((a) => a.words.map((w) => ({ key: w.key, text: w.text, ayah: a.number })));

const wordsAt = (cursor: number, over: Partial<Record<number, Partial<ReciteWord>>> = {}): ReciteWord[] =>
  flat.map((w, i) => ({
    ...w,
    state: (i < cursor ? 'said' : i === cursor ? 'current' : 'hidden') as ReciteWordState,
    slipped: false,
    paused: false,
    corrected: false,
    ...over[i],
  }));

const props = (over: Partial<RecitePageProps> = {}): RecitePageProps => ({
  model,
  words: wordsAt(0),
  style: getMushafStyle('green'),
  family: 'QCF_P003',
  fallbackFamily: 'UthmanicHafs',
  width: 390,
  height: 640,
  tries: 0,
  peeking: false,
  gild: true,
  pulse: null,
  header: 'Al-Baqarah · Juz 1',
  reduced: true,
  accessibilityLabel: '',
  ...over,
});

const renders = () => (cellText as jest.Mock).mock.calls.length;
const colorOf = (glyph: string) => StyleSheet.flatten(screen.getByText(glyph).props.style) as { color?: string; opacity?: number };
const glyphOf = (i: number) => model.lines.flatMap((l) => l.cells).find((c) => c.passageIndex === i)!.glyph!;
const outside = model.lines.flatMap((l) => l.cells).find((c) => !c.inPassage && !c.end)!;

beforeEach(() => (cellText as jest.Mock).mockClear());

it('prints the other ayat faintly, as context', async () => {
  await render(<RecitePage {...props()} />);
  expect(colorOf(outside.glyph!).opacity).toBeCloseTo(0.18);
});

it('draws words not yet recited clear, said words in ink', async () => {
  await render(<RecitePage {...props({ words: wordsAt(3) })} />);
  const ink = getMushafStyle('green').ink;
  expect(colorOf(glyphOf(2)).color).toBe(ink);
  expect(colorOf(glyphOf(3)).color).toBe('transparent');
  expect(colorOf(glyphOf(10)).color).toBe('transparent');
});

it('a peek shows the current word faintly in the accent colour', async () => {
  await render(<RecitePage {...props({ words: wordsAt(3), peeking: true })} />);
  const c = colorOf(glyphOf(3));
  expect(c.color).toBe(getMushafStyle('green').medallion);
  expect(c.opacity).toBeCloseTo(0.55);
});

it('a word said for the learner prints in the accent colour', async () => {
  await render(<RecitePage {...props({ words: wordsAt(3, { 2: { state: 'helped', corrected: true } }) })} />);
  expect(colorOf(glyphOf(2)).color).toBe(getMushafStyle('green').medallion);
});

it('without the page font, draws the Uthmani text', async () => {
  await render(<RecitePage {...props({ family: null, words: wordsAt(1) })} />);
  expect(screen.getByText(passage.ayat[0]!.words[0]!.text)).toBeTruthy();
});

describe('room for the ink', () => {
  // Native text views clip whatever falls outside their own frame: tall marks, long tails, medallions.
  const box = (glyph: string) => {
    const s = StyleSheet.flatten(screen.getByText(glyph).props.style) as Record<string, number>;
    return s;
  };
  const roomy = (s: Record<string, number>, face: string) => {
    const y = mushafInkPadY(s.fontSize!, face);
    expect(s.paddingHorizontal).toBeGreaterThanOrEqual(mushafInkPad(s.fontSize!));
    expect(s.paddingTop).toBeCloseTo(y.top);
    expect(s.paddingBottom).toBeCloseTo(y.bottom);
    // Cancelled exactly, so no word moves on the line.
    expect(s.marginHorizontal).toBe(-s.paddingHorizontal!);
    expect(s.marginTop).toBe(-s.paddingTop!);
    expect(s.marginBottom).toBe(-s.paddingBottom!);
  };
  const medallion = model.lines.flatMap((l) => l.cells).find((c) => c.end && c.inPassage)!;

  it.each([true, false])('words and medallions are never clipped (reduced motion: %s)', async (reduced) => {
    await render(<RecitePage {...props({ words: wordsAt(3), reduced })} />);
    for (const glyph of [glyphOf(0), glyphOf(2), glyphOf(3), medallion.glyph!, outside.glyph!]) roomy(box(glyph), 'qcf');
  });

  it('nor in the fallback font', async () => {
    await render(<RecitePage {...props({ family: null, words: wordsAt(1) })} />);
    roomy(box(passage.ayat[0]!.words[0]!.text), 'UthmanicHafs');
  });

  it('a word inking in fades itself, not a tight box around it', async () => {
    await render(<RecitePage {...props({ words: wordsAt(3), reduced: false })} />);
    const wrapper = screen.getByText(glyphOf(2)).parent!;
    expect(StyleSheet.flatten(wrapper.props.style)?.opacity).toBeUndefined();
    expect(box(glyphOf(2)).opacity).toBeDefined();
  });
});

describe('render budget', () => {
  it('saying one word redraws two cells: the word and the next', async () => {
    const { rerender } = await render(<RecitePage {...props({ words: wordsAt(5) })} />);
    const first = renders();
    expect(first).toBe(model.lines.reduce((n, l) => n + l.cells.length, 0));
    (cellText as jest.Mock).mockClear();
    await rerender(<RecitePage {...props({ words: wordsAt(6) })} />);
    expect(renders()).toBe(2);
  });

  it('a change that touches no word redraws no cell', async () => {
    const words = wordsAt(5);
    const { rerender } = await render(<RecitePage {...props({ words })} />);
    (cellText as jest.Mock).mockClear();
    await rerender(<RecitePage {...props({ words: [...words], accessibilityLabel: 'changed' })} />);
    expect(renders()).toBe(0);
  });

  it('finishing an ayah redraws only that ayah (it glows)', async () => {
    const ayah8 = passage.ayat[0]!.words.length;
    const { rerender } = await render(<RecitePage {...props({ words: wordsAt(ayah8 - 1) })} />);
    (cellText as jest.Mock).mockClear();
    await rerender(<RecitePage {...props({ words: wordsAt(ayah8) })} />);
    expect(renders()).toBe(ayah8 + 1);
  });
});

it('is one element for screen readers, labelled with what was recited', async () => {
  await render(<RecitePage {...props({ accessibilityLabel: 'Page 3. Recited so far: …' })} />);
  expect(screen.getByLabelText('Page 3. Recited so far: …')).toBeTruthy();
});

describe('ending at a tapped ayah', () => {
  const pick = { chapter: 2, from: 8, to: 57, stop: 9 };
  const cellAt = (verse: number) => {
    const c = model.lines.flatMap((l) => l.cells).find((x) => x.verseKey === `2:${verse}` && !x.end)!;
    return screen.getByText(c.glyph!, { includeHiddenElements: true }).parent!;
  };

  it('a tap on any word of an ayah from the start on names that ayah; one before it does nothing', async () => {
    const onPick = jest.fn();
    await render(<RecitePage {...props({ pick, onPick })} />);
    await fireEvent(cellAt(11), 'responderRelease');
    expect(onPick).toHaveBeenCalledWith(11);
    onPick.mockClear();
    await fireEvent(cellAt(7), 'responderRelease');
    expect(onPick).not.toHaveBeenCalled();
  });

  it('moving the end redraws only the two medallions', async () => {
    const onPick = jest.fn();
    const words = wordsAt(0);
    const { rerender } = await render(<RecitePage {...props({ words, pick, onPick })} />);
    const before = renders();
    await rerender(<RecitePage {...props({ words, pick: { ...pick, stop: 11 }, onPick })} />);
    expect(renders() - before).toBeLessThanOrEqual(2);
  });
});
