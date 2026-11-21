import { contrast } from '../../../theme/contrast';
import { palette } from '../../../theme/palettes';
import { readingStyleColors, TAFSIR_READING_STYLES } from '../../../theme/readingStyles';
import { parseTajweed, tajweedColour, TAJWEED_RULES } from '../tajweed';

describe('parseTajweed', () => {
  it('parses ordinary text and the three Quran Foundation word examples', () => {
    expect(parseTajweed('بِسۡمِ')).toEqual([{ text: 'بِسۡمِ' }]);
    expect(parseTajweed('<rule class=ham_wasl>ٱ</rule>للَّهِ')).toEqual([
      { text: 'ٱ', rule: 'ham_wasl' },
      { text: 'للَّهِ' },
    ]);
    const third = '<rule class=ham_wasl>ٱ</rule><rule class=laam_shamsiyah>ل</rule>رَّحۡمَ<rule class=madda_normal>ـٰ</rule>نِ';
    expect(parseTajweed(third)).toEqual([
      { text: 'ٱ', rule: 'ham_wasl' },
      { text: 'ل', rule: 'laam_shamsiyah' },
      { text: 'رَّحۡمَ' },
      { text: 'ـٰ', rule: 'madda_normal' },
      { text: 'نِ' },
    ]);
    expect(parseTajweed(third).map(({ text }) => text).join('')).toBe(third.replace(/<[^>]*>/g, ''));
  });

  it('accepts quoted classes and leaves unknown classes uncoloured', () => {
    expect(parseTajweed('<tajweed class="ghunnah">نّ</tajweed>')).toEqual([{ text: 'نّ', rule: 'ghunnah' }]);
    expect(parseTajweed('<rule class=\'future_rule\'>م</rule>')).toEqual([{ text: 'م' }]);
  });

  it('drops the content of a stray span.end and strips other tags', () => {
    const markup = '<span class=end>۞ drop this</span><b>بِسْمِ</b>';
    expect(parseTajweed(markup)).toEqual([{ text: 'بِسْمِ' }]);
    expect(parseTajweed(markup).map(({ text }) => text).join('')).toBe('بِسْمِ');
  });

  it('drops nested span content through the matching end tag', () => {
    const markup = '<span class=end>drop <span>nested</span> still dropped</span>بِسْمِ';
    expect(parseTajweed(markup)).toEqual([{ text: 'بِسْمِ' }]);
  });
});

describe('Tajweed palette contrast', () => {
  it.each([false, true])('keeps every rule above 4.5:1 on each reader style (dark=%s)', (dark) => {
    const j = palette('paper', dark);
    for (const style of TAFSIR_READING_STYLES) {
      const background = readingStyleColors(style, j).background;
      for (const { rule } of TAJWEED_RULES) {
        expect(contrast(tajweedColour(rule, style, background), background)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('blends Tajweed rule colours with an active glow colour while maintaining 4.5:1 WCAG contrast', () => {
    const bg = '#FBF4E4';
    const plain = tajweedColour('ghunnah', 'classic', bg);
    const roseBlended = tajweedColour('ghunnah', 'classic', bg, '#E0457B', 0.35);
    const skyBlended = tajweedColour('ghunnah', 'classic', bg, '#1E9BE0', 0.35);
    expect(roseBlended).not.toBe(plain);
    expect(skyBlended).not.toBe(plain);
    expect(roseBlended).not.toBe(skyBlended);
    expect(contrast(roseBlended, bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(skyBlended, bg)).toBeGreaterThanOrEqual(4.5);
  });
});

it('lists the complete Tajweed rule set in the colour key metadata', () => {
  expect(TAJWEED_RULES).toHaveLength(17);
  expect(TAJWEED_RULES.every(({ name, description, colour, example }) => name && description && colour && example)).toBe(true);
});
