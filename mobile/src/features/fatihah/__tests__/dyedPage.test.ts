import { page1Verses } from '../../../test-utils/page1';
import { blend, contrast } from '../../../theme/contrast';
import { palette, type Family } from '../../../theme/palettes';
import { buildDyedPage, dyeColors, dyedCount, dyeStates, MIN_INK_CONTRAST } from '../dyedPage';
import { freshAyahs } from '../dyeSeen';
import { JOURNEY_VERSE_KEYS } from '../journeyKeys';

const FAMILIES: Family[] = ['lapis', 'pearl', 'aurora', 'solarEclipse', 'noor', 'nightGold', 'paper'];

describe('buildDyedPage', () => {
  const page = buildDyedPage(page1Verses);

  it('lays out the seven ayat of page 1 on the Mushaf lines, every word from the Quran Foundation verse', () => {
    expect(page.ayahs.map((a) => a.verseKey)).toEqual([...JOURNEY_VERSE_KEYS]);
    const words = page.lines.flatMap((l) => l.words);
    const source = page1Verses.flatMap((v) => v.words.map((w) => ({ verseKey: v.verseKey, w })));
    expect(words).toHaveLength(source.length);
    words.forEach((word, i) => {
      expect(word.verseKey).toBe(source[i]!.verseKey);
      expect(word.arabic).toBe(source[i]!.w.textUthmani);
      expect(word.glyph).toBe(source[i]!.w.codeV2 ?? null);
    });
    // Lines in the printed order, never re-flowed.
    const numbers = page.lines.map((l) => l.lineNumber);
    expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
  });

  it('marks ayah-end markers, which carry no meaning to show', () => {
    const markers = page.lines.flatMap((l) => l.words).filter((w) => w.marker);
    expect(markers).toHaveLength(7);
    for (const m of markers) expect(m.gloss).toBeNull();
  });
});

describe('dye colours', () => {
  it.each(FAMILIES.flatMap((f) => [false, true].flatMap((dark) => [false, true].map((hc) => [f, dark, hc] as const))))(
    '%s dark=%s highContrast=%s keeps the ink readable on every dye',
    (family, dark, highContrast) => {
      const j = palette(family, dark, highContrast);
      const card = blend(j.card, j.bg);
      const c = dyeColors({ ink: j.ink, card, dark, highContrast });
      const floor = Math.min(MIN_INK_CONTRAST, contrast(j.ink, card));
      for (const ground of [c.done, c.wet, c.current]) {
        expect(contrast(j.ink, blend(ground, card))).toBeGreaterThanOrEqual(floor - 0.005);
      }
      // A dyed ayah has to look dyed, and the thread has to show against the page.
      expect(c.doneAlpha).toBeGreaterThan(0.08);
      expect(contrast(c.thread, card)).toBeGreaterThanOrEqual(3);
    },
  );
});

describe('journey states', () => {
  it('maps the journey to a state per ayah and counts the dyed ones', () => {
    const states = dyeStates({
      ayahs: JOURNEY_VERSE_KEYS.map((verseKey, i) => ({ verseKey, state: i < 2 ? 'done' : i === 2 ? 'current' : 'later' })),
    });
    expect(states.get('1:1')).toBe('done');
    expect(states.get('1:3')).toBe('current');
    expect(states.get('1:7')).toBe('later');
    expect(dyedCount(states)).toBe(2);
    expect(dyeStates(null).size).toBe(0);
  });

  it('dyes each ayah with the rising animation only once', () => {
    expect([...freshAyahs(['1:1', '1:2'], undefined)]).toEqual(['1:1', '1:2']);
    expect([...freshAyahs(['1:1', '1:2'], ['1:1'])]).toEqual(['1:2']);
    expect(freshAyahs(['1:1'], ['1:1']).size).toBe(0);
  });
});
