import { contrast } from '../../../theme/contrast';
import { palette, type Family } from '../../../theme/palettes';
import { widgetColours } from '../widgetLook';

const FAMILIES: Family[] = ['lapis', 'pearl', 'aurora', 'solarEclipse', 'noor', 'nightGold', 'paper'];

test.each(FAMILIES.flatMap((f) => [[f, false], [f, true]] as [Family, boolean][]))(
  '%s (dark: %s) is readable and opaque, glossy, flat and in high contrast',
  (family, dark) => {
    for (const [strength, high] of [[0, false], [1, false], [1.6, false], [1, true]] as const) {
      const c = widgetColours(palette(family, dark, high), strength);
      for (const colour of [...c.fill, ...c.rim, c.label, c.title, c.detail, c.on, c.off]) expect(colour).toMatch(/^#[0-9A-F]{6}$/i);
      for (const ground of c.fill) {
        for (const text of [c.label, c.title, c.detail]) expect(contrast(text, ground)).toBeGreaterThanOrEqual(4.5);
      }
    }
  },
);
