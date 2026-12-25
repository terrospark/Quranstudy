import { ACCENTS, isAccentId, retryAmber } from '../accents';
import { blend, contrast } from '../contrast';
import { palette, type Family } from '../palettes';

const FAMILIES: Family[] = ['lapis', 'pearl', 'aurora', 'solarEclipse', 'noor', 'nightGold', 'paper'];

it('keeps text and buttons readable with every accent on every theme, light and dark', () => {
  for (const family of FAMILIES) {
    for (const dark of [false, true]) {
      for (const { hex } of ACCENTS) {
        const j = palette(family, dark, false, hex);
        for (const bg of [j.bg, j.card]) {
          expect(contrast(j.accent, bg)).toBeGreaterThanOrEqual(4.5);
          expect(contrast(j.tealGraphic, bg)).toBeGreaterThanOrEqual(3);
        }
        expect(contrast(j.buttonInk, j.buttonFill)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(j.tintInk, j.tintFill)).toBeGreaterThanOrEqual(4.5);
      }
    }
  }
});

it('keeps the selected tab label readable on its capsule with every accent, theme and contrast setting', () => {
  for (const family of FAMILIES) {
    for (const dark of [false, true]) {
      for (const highContrast of [false, true]) {
        for (const { hex } of ACCENTS) {
          const j = palette(family, dark, highContrast, hex);
          // The capsule is translucent: it is seen over the page, the bar's surface or a card.
          for (const under of [j.bg, j.surface, blend(j.card, j.bg)]) {
            expect(contrast(j.tabActiveInk, blend(j.tabActive, under))).toBeGreaterThanOrEqual(4.5);
          }
        }
      }
    }
  }
});

it('gives the row chevron (goldText) at least 3:1 as a graphic on every theme, with and without an accent', () => {
  for (const family of FAMILIES) {
    for (const dark of [false, true]) {
      for (const hex of [null, ...ACCENTS.map((a) => a.hex)]) {
        const j = palette(family, dark, false, hex);
        for (const under of [j.bg, blend(j.card, j.bg)]) {
          expect(contrast(j.goldText, under)).toBeGreaterThanOrEqual(3);
        }
      }
    }
  }
});

it('caches the ready-made theme and the picked one', () => {
  expect(palette('paper', false, false, null)).toBe(palette('paper', false));
  const hex = ACCENTS[0].hex;
  expect(palette('paper', false, false, hex)).toBe(palette('paper', false, false, hex));
});

it('validates accent ids', () => {
  expect(isAccentId('garnet')).toBe(true);
  expect(isAccentId('emerald')).toBe(false);
});

it('draws the retry amber at 3:1 or more on the card, background and surface of every theme, light, dark and high contrast', () => {
  for (const family of FAMILIES) {
    for (const [dark, highContrast] of [[false, false], [true, false], [false, true], [true, true]] as const) {
      const j = palette(family, dark, highContrast);
      const amber = retryAmber(j);
      for (const bg of [j.card, j.bg, j.surface]) expect(contrast(amber, bg)).toBeGreaterThanOrEqual(3);
      // Still a warm amber, not the theme's own gold or accent.
      const hexHue = (() => {
        const [r, g, b] = [1, 3, 5].map((i) => parseInt(amber.slice(i, i + 2), 16) / 255);
        const max = Math.max(r!, g!, b!);
        const d = max - Math.min(r!, g!, b!);
        const h = max === r ? ((g! - b!) / d) % 6 : max === g ? (b! - r!) / d + 2 : (r! - g!) / d + 4;
        return (h * 60 + 360) % 360;
      })();
      expect(hexHue).toBeGreaterThan(30);
      expect(hexHue).toBeLessThan(50);
    }
  }
});

it('keeps the amber as it is where it already reads, and darkens it on light cards', () => {
  expect(retryAmber(palette('lapis', true, false))).toBe('#D4952B');
  expect(retryAmber(palette('lapis', false, false))).not.toBe('#D4952B');
});
