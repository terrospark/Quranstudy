import { ACCENTS } from '../accents';
import { contrast } from '../contrast';
import { colourGap, hueOf, TRIMS } from '../dye';
import { palette, type Family } from '../palettes';
import { useThemeSettings, VALID_FAMILIES } from '../settings';

const HARD = ['#FFFF00', '#FFFFFF', '#000000', '#808080', '#00FF00', '#0000FF', '#FF0000', '#0A0E1F', '#C2185B', '#00FFFF', '#FF00FF'];
/** A fixed spread over the whole cube, so a failure can be repeated. */
const SPREAD = Array.from({ length: 60 }, (_, i) => `#${((i * 279_470_273) % 0x1000000).toString(16).padStart(6, '0')}`.toUpperCase());
const MODES = [[false, false], [true, false], [false, true], [true, true]] as const;

it('reads on every surface, whatever colour is picked', () => {
  const bad: string[] = [];
  const looks: [Family, string | null][] = [...VALID_FAMILIES.map((f) => [f, null] as [Family, null]), ...[...HARD, ...SPREAD].map((c) => ['lapis', c] as [Family, string])];
  for (const [family, colour] of looks) {
    for (const trim of colour ? TRIMS : [null]) {
      for (const [dark, high] of MODES) {
        const j = palette(family, dark, high, colour, trim);
        const min = high ? 7 : 4.5;
        const need = (what: string, one: string, two: string, least: number) => {
          const c = contrast(one, two);
          if (c < least) bad.push(`${colour ?? family} ${trim} dark=${dark} high=${high} ${what} ${c.toFixed(2)} < ${least}`);
        };
        for (const [name, under] of [['bg', j.bg], ['card', j.card]] as const) {
          need(`ink/${name}`, j.ink, under, 7);
          need(`soft/${name}`, j.soft, under, min);
          need(`muted/${name}`, j.muted, under, min);
          need(`accent/${name}`, j.accent, under, min);
          need(`goldText/${name}`, j.goldText, under, min);
          need(`error/${name}`, j.error, under, 4.5);
          need(`right/${name}`, j.right, under, 4.5);
          need(`gold/${name}`, j.gold, under, 3);
          need(`button/${name}`, j.buttonFill, under, 3);
        }
        need('button label', j.buttonInk, j.buttonFill, min);
        need('icon on its tint', j.tintInk, j.tintFill, min);
        for (const role of ['ink', 'soft', 'muted'] as const) need(`${role} on a track`, j[role], j.track, 4.5);
        need('right label', j.rightInk, j.right, 4.5);
      }
    }
  }
  expect(bad).toEqual([]);
});

it('keeps the picked hue on the button (yellow and lime may lean to amber and green)', () => {
  for (const colour of [...HARD, ...SPREAD]) {
    const pick = hueOf(colour);
    if (pick.C < 0.03 || (pick.h > 85 && pick.h < 142)) continue;
    for (const dark of [false, true]) {
      const moved = Math.abs(((hueOf(palette('lapis', dark, false, colour).buttonFill).h - pick.h + 540) % 360) - 180);
      expect({ colour, dark, close: moved < 15 }).toEqual({ colour, dark, close: true });
    }
  }
});

it('leaves a colour that already reads exactly as it was picked', () => {
  expect(palette('lapis', false, false, '#C2185B').buttonFill).toBe('#C2185B');
  expect(palette('lapis', false).buttonFill).toBe('#23389A');
});

it('uses one blue on Lapis: button, portion card, icons and tint share a hue', () => {
  for (const dark of [false, true]) {
    const j = palette('lapis', dark);
    const { h } = hueOf(j.buttonFill);
    for (const c of [j.accent, j.tintFill, ...j.washes.progress]) {
      expect(Math.abs(hueOf(c).h - h)).toBeLessThan(12);
    }
  }
});

it('shows a fault in a red that is not the theme’s own colour', () => {
  for (const colour of ['#FF0000', '#B3261E', '#8C1028']) {
    for (const dark of [false, true]) {
      const j = palette('lapis', dark, false, colour);
      expect(colourGap(j.error, j.buttonFill)).toBeGreaterThanOrEqual(0.08);
    }
  }
});

describe('a look saved before any colour could be picked', () => {
  const merge = (saved: unknown) => useThemeSettings.persist.getOptions().merge!(saved, useThemeSettings.getInitialState());

  it('keeps its accent as the colour, on the ornament too', () => {
    for (const { id, hex } of ACCENTS) {
      for (const family of VALID_FAMILIES) {
        const s = merge({ family, appearance: 'dark', glass: 'balanced', accent: id });
        expect(s).toEqual(expect.objectContaining({ family, appearance: 'dark', colour: hex.toUpperCase(), trim: 'same' }));
        expect(s).not.toHaveProperty('accent');
      }
    }
  });

  it('keeps its theme when it had no accent', () => {
    for (const family of VALID_FAMILIES) expect(merge({ family, accent: null })).toEqual(expect.objectContaining({ family, colour: null, trim: null }));
  });

  it('turns damaged values into the defaults', () => {
    for (const saved of [null, {}, { family: 'x', accent: 'emerald' }, { colour: 'red', trim: 7 }, { colour: '#12345', trim: 'brass' }, { accent: { a: 1 } }]) {
      const s = merge(saved);
      expect(s).toEqual(expect.objectContaining({ family: 'lapis', colour: null, trim: null }));
      expect(palette(s.family, false, false, s.colour, s.trim).bg).toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it('keeps light, dark or system, and nothing else', () => {
    expect(merge({ appearance: 'dark' }).appearance).toBe('dark');
    for (const appearance of ['sepia', 7, null]) expect(['system', 'light', 'dark']).toContain(merge({ appearance }).appearance);
  });
});

it('Apply saves a colour, and drops one that is not a colour', () => {
  useThemeSettings.getState().applyLook({ colour: '#c2185b', trim: 'silver', glass: 'minimal' });
  expect(useThemeSettings.getState()).toEqual(expect.objectContaining({ colour: '#C2185B', trim: 'silver', reduceGlass: true }));
  useThemeSettings.getState().applyLook({ colour: 'blue', trim: 'brass' as never });
  expect(useThemeSettings.getState()).toEqual(expect.objectContaining({ colour: null, trim: null }));
});

it('keeps a gold ornament gold beside a bright yellow, and silver silver beside a gold', () => {
  for (const dark of [false, true]) {
    const lapisGold = palette('lapis', dark).gold;
    expect(colourGap(palette('lapis', dark, false, '#FFFF00', 'gold').gold, lapisGold)).toBeLessThan(0.1);
    const silver = palette('lapis', dark, false, '#C5A266', 'silver').gold;
    expect(hueOf(silver).C).toBeLessThan(0.04);
  }
});
