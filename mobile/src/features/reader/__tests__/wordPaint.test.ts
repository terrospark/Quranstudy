import { palette } from '../../../theme/palettes';
import { GLOW_HEX, markGlow, markStyle, readableOn, verseHighlight } from '../highlight';
import {
  haloStyle,
  litAyahs,
  pageWordBackground,
  recitedMark,
  recitedPaint,
  tajweedGround,
  tileWordBackground,
  wordPalette,
} from '../wordPaint';
import { contrast, withAlpha } from '../../../theme/contrast';

const j = palette('lapis', false);
const tile = wordPalette(j, { surface: 'tile', readerStyle: 'paper', highlightStyle: 'box', glowColour: 'accent' });
const page = wordPalette(j, { surface: 'page', readerStyle: 'paper', highlightStyle: 'box', glowColour: 'accent' });

describe('the palette a layout paints with', () => {
  it('follows the reader\'s page style on a word-by-word tile', () => {
    expect(tile.hl).toEqual(verseHighlight(j, 'paper', 'box', 'accent'));
  });

  it('follows along in the classic colours on a printed page, whatever the page style', () => {
    expect(page.hl).toEqual(verseHighlight(j, 'classic', 'box', 'accent'));
  });

  it('offers a mark for every highlighter colour', () => {
    expect(Object.keys(page.markStyles).sort()).toEqual(['emerald', 'gold', 'rose', 'sky', 'violet']);
    expect(page.markStyles.rose).toEqual(markStyle(j, 'paper', 'rose').word);
  });
});

describe('a word-by-word cell', () => {
  const { hl } = tile;
  it('shows the recited word over a root thread and a known word', () => {
    expect(tileWordBackground(hl, { lit: true, threadTint: '#123456', known: true })).toBe(hl.word);
  });
  it('shows a root thread over a known word', () => {
    expect(tileWordBackground(hl, { lit: false, threadTint: '#123456', known: true })).toBe('#123456');
  });
  it('tints a known word and leaves the rest clear', () => {
    expect(tileWordBackground(hl, { lit: false, threadTint: null, known: true })).toBe('rgba(16, 163, 107, 0.08)');
    expect(tileWordBackground(hl, { lit: false, threadTint: null, known: false })).toBe(hl.clear);
  });
});

describe('a printed word', () => {
  const { hl, markStyles } = page;
  const rest = { active: false, startingVerse: false };
  it('puts no box behind a colour-marked word: its letters glow instead', () => {
    expect(pageWordBackground(hl, 'glow', { ...rest, highlight: 'rose' })).toBe('transparent');
    expect(pageWordBackground(hl, 'glow', { ...rest, highlight: 'rose', preview: true })).toBe('transparent');
    expect(pageWordBackground(hl, 'box', { ...rest, mark: markStyles.gold })).toBe('transparent');
  });
  it('still boxes the recited word of a marked ayah in box style', () => {
    expect(pageWordBackground(hl, 'box', { ...rest, highlight: 'rose', active: true })).toBe(hl.word);
  });
  it('boxes the recited word only in box style', () => {
    expect(pageWordBackground(hl, 'box', { ...rest, active: true })).toBe(hl.word);
    expect(pageWordBackground(hl, 'glow', { ...rest, active: true })).toBe('transparent');
  });
  it('bands the ayah the reader opened at, and is otherwise bare', () => {
    expect(pageWordBackground(hl, 'box', { ...rest, startingVerse: true })).toBe(hl.band);
    expect(pageWordBackground(hl, 'box', rest)).toBe('transparent');
  });
});

describe('the ground a tajweed colour is judged against', () => {
  it('is the bare page for an unlit word', () => {
    expect(tajweedGround('#ffffff', { fill: 'transparent', lit: false, marked: false })).toEqual({ background: '#ffffff', mix: 0.18 });
    expect(tajweedGround('#ffffff', { fill: undefined, lit: false, marked: false }).background).toBe('#ffffff');
  });
  it('is the fill over the page, leaning furthest to the glow when lit', () => {
    const lit = tajweedGround('#ffffff', { fill: 'rgba(0, 0, 0, 0.5)', lit: true, marked: true });
    expect(lit.mix).toBe(0.36);
    expect(lit.background).not.toBe('#ffffff');
  });
  it('leans part way for a marked word', () => {
    expect(tajweedGround('#ffffff', { fill: null, lit: false, marked: true }).mix).toBe(0.3);
    expect(tajweedGround('#ffffff', { fill: null, lit: false, marked: true, markMix: 0.32 }).mix).toBe(0.32);
  });
});

describe('the Recited ayah in reflowed Free roam', () => {
  it('is a filled box in box style', () => {
    const { hl } = page;
    expect(recitedPaint(hl, 'box')).toEqual({ background: hl.word, glow: null, accent: hl.accent });
  });
  it('is a soft band with glowing letters in glow style', () => {
    const hl = verseHighlight(j, 'classic', 'glow', 'accent');
    const paint = recitedPaint(hl, 'glow');
    expect(paint.background).toBe(withAlpha(hl.accent, 0.14));
    expect(paint.glow).toBe(hl.glow);
    expect(haloStyle(hl.glow)).toEqual({
      textShadowColor: hl.glow.textShadowColor,
      textShadowRadius: hl.glow.textShadowRadius,
      textShadowOffset: hl.glow.textShadowOffset,
    });
  });
});

describe('the ayahs lit on a printed page', () => {
  const saved = { '2:1': 'rose', '2:2': 'sky' };
  it('are just the saved marks when nothing is selected or recited', () => {
    expect(litAyahs(saved, null, 'gold', null, 'gold')).toBe(saved);
  });
  it('put the selection over a saved mark, and the Recited ayah over both', () => {
    expect(litAyahs(saved, '2:1', 'emerald', null, 'gold')).toEqual({ '2:1': 'emerald', '2:2': 'sky' });
    expect(litAyahs(saved, '2:1', 'emerald', '2:1', 'gold')).toEqual({ '2:1': 'gold', '2:2': 'sky' });
  });
  it('wash the Recited ayah in the Glow colour, gold for the accent', () => {
    expect(recitedMark('accent')).toBe('gold');
    expect(recitedMark('rose')).toBe('rose');
  });
});

describe('a colour-marked ayah on the page', () => {
  it('glows in its colour with the recitation glow radius, readable on the page', () => {
    const glow = markGlow('gold', '#000000', { textShadowRadius: 10 });
    expect(glow.textShadowRadius).toBe(10);
    expect(glow.textShadowOffset).toEqual({ width: 0, height: 0 });
    expect(glow.color).toBe(readableOn(GLOW_HEX.gold, '#000000'));
    expect(glow.textShadowColor).toBe(withAlpha(glow.color, 0.8));
    // On a white page gold is darkened until it reads.
    expect(contrast(markGlow('gold', '#FFFFFF', { textShadowRadius: 10 }).color, '#FFFFFF')).toBeGreaterThanOrEqual(3);
  });
});
