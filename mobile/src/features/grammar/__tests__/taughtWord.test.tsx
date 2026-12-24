import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { palette } from '../../../theme/palettes';
import { readOutlinesSync } from '../outlineSource';
import { signsFor, signsNamed, signsOf, signsTaught } from '../signs';
import { taughtTexts } from '../taughtTexts';
import { TaughtWord } from '../TaughtWord';
import { ABOVE, BELOW, EM, hasShape, wordShape } from '../wordShape';

const outlines = readOutlinesSync()!;
const ALL = ['u', 'n', 'i', 'a', 'al', 'taa'] as const;
const RERUN = 'run: python3 tools/words/bake.py';

describe('the baked outlines', () => {
  it('hold every word that is drawn large, and no other', () => {
    expect([RERUN, taughtTexts().filter((t) => !hasShape(t))]).toEqual([RERUN, []]);
    const wanted = new Set(taughtTexts());
    expect([RERUN, Object.keys(outlines.words).filter((t) => !wanted.has(t))]).toEqual([RERUN, []]);
  });

  it('were made from the font the lesson uses', () => {
    const font = readFileSync(join(__dirname, '../../../../assets/fonts/ScheherazadeNew-Regular.ttf'));
    expect(EM).toBe(outlines.em);
    expect([RERUN, outlines.font]).toEqual([RERUN, createHash('sha256').update(font).digest('hex')]);
  });
});

describe('the shape of a word', () => {
  it('keeps every glyph and every sign inside its box', () => {
    for (const text of taughtTexts()) {
      const { box, seats, bar, dots, glyphs } = wordShape(text, signsOf(text))!;
      const parts = [...seats.map((s) => s.box), ...(bar ? [bar] : []), ...dots.map((d) => ({ left: d.x - d.r, right: d.x + d.r, top: d.y - d.r, bottom: d.y + d.r }))];
      for (const p of parts) expect([text, p.left >= box.left && p.right <= box.right && p.top >= box.top && p.bottom <= box.bottom]).toEqual([text, true]);
      expect(glyphs.length).toBeGreaterThan(0);
      // One baseline for all: no word needs a taller line than the others.
      expect([text, box.top, box.bottom]).toEqual([text, -ABOVE, BELOW]);
    }
  });

  it('does not move when its signs come and go', () => {
    for (const text of taughtTexts()) expect(wordShape(text, [])!.box).toEqual(wordShape(text, ALL)!.box);
  });

  it('puts the bead on the real mark: above the letters for -u and -a, below the line for -i', () => {
    const bead = (text: string) => wordShape(text, signsOf(text))!.seats.at(-1)!;
    expect(bead('الْبَيْتُ').box.bottom).toBeLessThan(0);
    expect(bead('الْمُدَرِّسَ').box.bottom).toBeLessThan(0);
    expect(bead('الْبَيْتِ').box.top).toBeGreaterThan(0);
    for (const text of taughtTexts()) {
      const s = wordShape(text, signsOf(text))!;
      if (s.seats.length > 0) expect([text, s.glyphs.filter((g) => g.mark !== null).length]).toEqual([text, 1]);
      // A word that carries an ending always has a mark to put the bead on.
      if (signsOf(text).some((x) => 'uia'.includes(x))) expect([text, s.seats.length]).toEqual([text, signsOf(text).includes('n') ? 2 : 1]);
      if (signsOf(text).includes('al')) expect([text, s.bar !== null]).toEqual([text, true]);
      if (signsOf(text).includes('taa')) expect([text, s.dots.length]).toEqual([text, 2]);
    }
  });
});

describe('the mark on its bead', () => {
  const box = (text: string) => {
    const s = wordShape(text, signsOf(text))!;
    const g = s.glyphs.find((x) => x.mark !== null)!;
    const [, left, top, right, bottom] = outlines.glyphs.find((o) => o[0] === g.d)!;
    return { s, g, left: g.x + left * g.scale, right: g.x + right * g.scale, top: g.y + top * g.scale, bottom: g.y + bottom * g.scale };
  };

  it('is drawn larger, and stands wholly on the beads', () => {
    for (const text of taughtTexts().filter((t) => signsOf(t).some((x) => 'uia'.includes(x)))) {
      const { s, g, left, right, top, bottom } = box(text);
      expect([text, g.scale > 1 || bottom - top > 0.3 * outlines.em]).toEqual([text, true]);
      const on = { left: Math.min(...s.seats.map((x) => x.box.left)), right: Math.max(...s.seats.map((x) => x.box.right)), top: Math.min(...s.seats.map((x) => x.box.top)), bottom: Math.max(...s.seats.map((x) => x.box.bottom)) };
      expect([text, left >= on.left && right <= on.right && top >= on.top && bottom <= on.bottom]).toEqual([text, true]);
    }
  });

  it('has its second bead on the free side, past the end of the word', () => {
    for (const text of taughtTexts().filter((t) => signsOf(t).includes('n'))) {
      const { s, left, right } = box(text);
      const [second, first] = s.seats.map((x) => (x.box.left + x.box.right) / 2);
      expect([text, Math.abs(first - (left + right) / 2) < 2, second < first]).toEqual([text, true, true]);
    }
  });

  it('has no bead edge drawn over another bead', async () => {
    await render(<TaughtWord text="بَيْتٌ" size={34} signs={['u', 'n']} />);
    for (const id of ['sign-n', 'sign-u']) expect(screen.getByTestId(id).props.stroke ?? null).toBeNull();
  });
});

describe('TaughtWord', () => {
  it('is one plain word to a screen reader, whatever signs it carries', async () => {
    await render(<TaughtWord testID="w" text="الْبَيْتُ" size={34} signs={['u', 'al']} />);
    expect(screen.getByTestId('w').props).toMatchObject({ accessible: true, accessibilityRole: 'text', accessibilityLabel: 'الْبَيْتُ' });
    expect(screen.queryByText('الْبَيْتُ')).toBeNull();
    expect(screen.getByTestId('sign-u')).toBeTruthy();
    expect(screen.getByTestId('sign-al')).toBeTruthy();
    expect(screen.queryByTestId('sign-n')).toBeNull();
  });

  it('sets each letter in its own place by a transform, which every platform obeys', async () => {
    await render(<TaughtWord text="بَيْتٌ" size={34} />);
    const { glyphs } = wordShape('بَيْتٌ', [])!;
    // A path's own x and y are ignored on the web, and the letters pile up.
    expect(screen.getAllByTestId('glyph').map((g) => g.props.matrix)).toEqual(glyphs.map((g) => [1, 0, 0, 1, g.x, g.y]));
  });

  it('may shrink to its place but never grow past it', async () => {
    await render(<TaughtWord testID="w" text="الْمُدَرِّسُ" size={46} />);
    expect(StyleSheet.flatten(screen.getByTestId('w').props.style)).toMatchObject({ maxWidth: '100%' });
  });

  it('is ordinary text when it has no outline', async () => {
    await render(<TaughtWord testID="w" text="كَلِمَةٌ" size={34} signs={['u', 'n']} />);
    expect(screen.getByText('كَلِمَةٌ').props.accessibilityLabel).toBe('كَلِمَةٌ');
    expect(screen.queryByTestId('sign-u')).toBeNull();
  });

  it('has three sign colours that differ, in light and dark', () => {
    for (const dark of [false, true]) {
      const { gold, teal, rose } = palette('lapis', dark).signs;
      expect(new Set([gold.mark, teal.mark, rose.mark]).size).toBe(3);
    }
  });
});

describe('which signs a word carries', () => {
  it('reads them from the last mark, al- and the feminine ending', () => {
    expect(signsOf('بَيْتٌ')).toEqual(['u', 'n']);
    expect(signsOf('الْبَيْتِ')).toEqual(['i', 'al']);
    expect(signsOf('الْمُدَرِّسَ')).toEqual(['a', 'al']);
    expect(signsOf('سَيَّارَةٌ')).toEqual(['u', 'n', 'taa']);
    expect(signsOf('أُمٌّ')).toEqual(['u', 'n']);
    expect(signsOf('فِي الْبَيْتِ')).toEqual(['i', 'al']);
  });

  it('leaves a vowel that is no ending alone', () => {
    for (const w of ['هُوَ', 'تَحْتَ', 'جَلَسَ', 'نَحْنُ', 'مَنْ', 'هَذَا', 'الَّذِي', 'بَيْتُهُ']) expect([w, signsOf(w)]).toEqual([w, []]);
  });

  it('shows them in the rung that teaches them and the next, then only on a tap', () => {
    expect(signsFor('بَيْتٌ', 'b1-01').now).toEqual(['u', 'n']);
    expect(signsFor('نَجْمٌ', 'b1-02').now).toEqual(['u', 'n']);
    expect(signsFor('مِفْتَاحٌ', 'b1-05')).toEqual({ now: [], tapped: ['u', 'n'] });
    expect(signsFor('الْمَسْجِدُ', 'b1-04a').now).toEqual(['u', 'al']);
    expect(signsFor('سَيَّارَةٌ', 'b1-06')).toEqual({ now: ['taa'], tapped: ['u', 'n', 'taa'] });
    expect(signsFor('غُرْفَةٌ', 'b1-07').now).toEqual(['taa']);
  });

  it('never shows a sign before its rung has taught it', () => {
    expect(signsFor('الْبَيْتُ', 'b1-01').tapped).toEqual(['u']);
    expect(signsFor('الْبَيْتِ', 'b1-03').tapped).toEqual(['al']);
    expect(signsFor('سَيَّارَةٌ', 'b1-05').tapped).not.toContain('taa');
    expect(signsFor('الْمُدَرِّسَ', 'b1-10').tapped).toEqual(['al']);
    expect(signsTaught('b2-01')).toEqual([]);
    expect(signsNamed('ـُ and ـِ', 'b1-01')).toEqual(['u']);
  });
});
