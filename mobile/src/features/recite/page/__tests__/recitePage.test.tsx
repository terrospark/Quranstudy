import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { page3Passage, page3Verses } from '../../../../test-utils/page3';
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
