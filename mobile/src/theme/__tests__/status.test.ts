import { ACCENTS } from '../accents';
import { blend, contrast, withAlpha } from '../contrast';
import { palette, type Family, type Jariya } from '../palettes';
import { readingStyleColors } from '../readingStyles';
import { statusInk, STATUS_AMBER, STATUS_GREEN } from '../status';
import { readerInks } from '../../features/reader/appearance';
import { TAFSIR_READING_STYLES } from '../../state/tafsirReading';

const FAMILIES: Family[] = ['lapis', 'pearl', 'aurora', 'solarEclipse', 'noor', 'nightGold', 'paper'];
const KNOWN_TINT = 'rgba(16, 163, 107, 0.08)'; // src/features/reader/wordPaint.ts
const ACCENT_CHOICES = [null, ...ACCENTS.map((a) => a.hex)];

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const isGreen = (hex: string) => { const [r, g, b] = rgb(hex); return g > r && g > b; };
const isAmber = (hex: string) => { const [r, g, b] = rgb(hex); return r > g && g > b; };

function themes(run: (j: Jariya, name: string) => void) {
  for (const family of FAMILIES) {
    for (const dark of [false, true]) {
      for (const highContrast of [false, true]) {
        for (const accent of ACCENT_CHOICES) {
          run(palette(family, dark, highContrast, accent), `${family} dark=${dark} hc=${highContrast} accent=${accent}`);
        }
      }
    }
  }
}

describe('status colours stay apart and readable', () => {
  it('on the reader page: every theme, accent and reading style', () => {
    const failures: string[] = [];
    themes((j, name) => {
      for (const style of TAFSIR_READING_STYLES) {
        const inks = readerInks(j, style);
        const page = blend(inks.background, j.bg);
        const memorized = statusInk('memorized', page);
        const learning = statusInk('learning', page);
        // The known-word dot: a graphic, drawn on the cell's faint green fill.
        const cell = blend(KNOWN_TINT, page);
        const border = statusInk('memorized', cell, 3);
        const where = `${name} style=${style}`;
        if (memorized === learning) failures.push(`${where}: memorised == learning (${memorized})`);
        for (const [label, c] of [['memorised', memorized], ['learning', learning], ['known dot', border]] as const) {
          for (const [other, o] of [['text', inks.text], ['muted', inks.muted], ['accent', inks.accent]] as const) {
            if (c.toLowerCase() === o.toLowerCase()) failures.push(`${where}: ${label} == page ${other} (${c})`);
          }
        }
        if (!isGreen(memorized) || !isGreen(border)) failures.push(`${where}: memorised is not green (${memorized}, ${border})`);
        if (!isAmber(learning)) failures.push(`${where}: learning is not amber (${learning})`);
        if (contrast(memorized, page) < 4.5) failures.push(`${where}: memorised ${contrast(memorized, page).toFixed(2)}`);
        if (contrast(learning, page) < 4.5) failures.push(`${where}: learning ${contrast(learning, page).toFixed(2)}`);
        // Only the dot is claimed at 3:1. The cell outline is the same green at 32% and is decoration, not a cue.
        if (contrast(border, cell) < 3) failures.push(`${where}: dot ${contrast(border, cell).toFixed(2)}`);
        // Text on a pill of its own colour (12% count, 14% badge) is judged on the pill, not the bare page.
        for (const wash of [0.12, 0.14]) {
          for (const kind of ['memorized', 'learning'] as const) {
            const ink = statusInk(kind, page, 4.5, wash);
            const c = contrast(ink, blend(withAlpha(ink, wash), page));
            if (c < 4.5) failures.push(`${where}: ${kind} on its ${wash} wash ${c.toFixed(2)}`);
          }
        }
        if (statusInk('memorized', page, 4.5, 0.14) === statusInk('learning', page, 4.5, 0.14)) failures.push(`${where}: washed memorised == learning`);
      }
    });
    expect(failures).toEqual([]);
  });

  it('on the ayah sheet: every theme and accent', () => {
    const failures: string[] = [];
    themes((j, name) => {
      const grounds = [blend(j.sheet, j.bg), blend(j.card, j.bg)];
      const memorized = statusInk('memorized', grounds, 4.5, 0.16);
      const learning = statusInk('learning', grounds, 4.5, 0.16);
      if (memorized === learning) failures.push(`${name}: memorised == learning`);
      for (const c of [memorized, learning]) {
        if ([j.ink, j.muted, j.accent].some((o) => o.toLowerCase() === c.toLowerCase())) failures.push(`${name}: ${c} is an ordinary ink`);
        for (const g of grounds) {
          // Bare, and on the strongest wash of itself the sheet draws (16%).
          for (const under of [g, blend(withAlpha(c, 0.16), g)]) {
            if (contrast(c, under) < 4.5) failures.push(`${name}: ${c} on ${under} ${contrast(c, under).toFixed(2)}`);
          }
        }
      }
      if (!isGreen(memorized) || !isAmber(learning)) failures.push(`${name}: hue (${memorized}, ${learning})`);
    });
    expect(failures).toEqual([]);
  });

  it('keeps the usual green and amber wherever they already read', () => {
    expect(statusInk('memorized', '#15171A')).toBe(STATUS_GREEN);
    expect(statusInk('learning', '#15171A')).toBe(STATUS_AMBER);
    expect(statusInk('memorized', '#FFFFFF', 3)).toBe(STATUS_GREEN);
    // On white the usual colours are too pale for text, so a darker step of the same hue is used.
    expect(statusInk('memorized', '#FFFFFF')).not.toBe(STATUS_GREEN);
    expect(contrast(statusInk('learning', readingStyleColors('paper', palette('paper', false)).background), '#F4ECD8')).toBeGreaterThanOrEqual(4.5);
  });
});
