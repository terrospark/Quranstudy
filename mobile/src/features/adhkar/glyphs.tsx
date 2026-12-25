import { Circle, G, Path } from 'react-native-svg';
import type { SuggestionKind } from './logic';
import { starPath } from './ornament';
import type { ShelfKey } from './shelves';

export type HisnGlyph = 'morning' | 'evening' | 'check' | 'book' | 'portal' | ShelfKey;

/** Line drawings on a 24-unit square. */
const LINES: Record<HisnGlyph, string> = {
  morning:
    'M16 12A4 4 0 1 1 8 12A4 4 0 1 1 16 12M12 3.6v2M12 18.4v2M3.6 12h2M18.4 12h2M6.1 6.1l1.4 1.4M16.5 16.5l1.4 1.4M17.9 6.1l-1.4 1.4M7.5 16.5l-1.4 1.4',
  evening: 'M3.8 16.2h16.4M7.6 16.2a4.4 4.4 0 0 1 8.8 0M12 6.6v2.1M5.2 9.6l1.6 1.4M18.8 9.6l-1.6 1.4M7.6 19.6h8.8',
  check: 'M5.4 12.6l4.4 4.4 8.8-9.4',
  book: 'M12 6.6C10 5 7.2 4.6 4 4.8v13c3.2-.2 6 .2 8 1.8 2-1.6 4.8-2 8-1.8v-13c-3.2-.2-6 .2-8 1.8zM12 6.6v13',
  portal: 'M5.2 20.4V10.8c0-3.5 3.9-4.7 6.8-7.8 2.9 3.1 6.8 4.3 6.8 7.8v9.6M3 20.4h18',
  dayNight: 'M19.6 14.4A8 8 0 1 1 9.8 4.3a6.4 6.4 0 0 0 9.8 10.1zM17 4.2v3.6M15.2 6h3.6',
  homeDress: 'M3.8 11.2L12 4l8.2 7.2M6 9.6V20h12V9.6M10 20v-5.4h4V20',
  wuduMosque:
    'M12 3.4c3.6 4.2 6.2 7.3 6.2 10.6a6.2 6.2 0 0 1-12.4 0c0-3.3 2.6-6.4 6.2-10.6zM8.9 14.6a3.2 3.2 0 0 0 2.7 2.8',
  prayer:
    'M4.8 20.2V11c0-3.5 4.2-4.6 7.2-7.8 3 3.2 7.2 4.3 7.2 7.8v9.2M3 20.2h18M9.2 20.2V15c0-1.6 1.6-2.2 2.8-3.4 1.2 1.2 2.8 1.8 2.8 3.4v5.2',
  hardship: 'M12 3.2l7.6 2.7v5.3c0 4.7-3.2 8-7.6 9.8-4.4-1.8-7.6-5.1-7.6-9.8V5.9zM8.7 12l2.4 2.4 4.3-4.6',
  lifeDeath:
    'M12 20.8V11.6M12 12c0-4.2 2.6-6.7 7.8-6.7 0 4.6-2.9 6.7-7.8 6.7zM12 16c0-3-2.2-5.1-7-5.1 0 3.7 2.5 5.1 7 5.1z',
  sky: 'M7.2 15.2a3.9 3.9 0 0 1-.3-7.8A5.5 5.5 0 0 1 17.4 8.5a3.4 3.4 0 0 1-.4 6.7zM8.6 18l-1 2.4M12.6 18l-1 2.4M16.6 18l-1 2.4',
  food: 'M3.6 11.6h16.8a8.4 8.4 0 0 1-16.8 0zM8.4 20.4h7.2M9.4 8.4c0-1.6 1.5-1.6 1.5-3.2M13.6 8.4c0-1.6 1.5-1.6 1.5-3.2',
  people:
    'M12.3 8.4A3.3 3.3 0 1 1 5.7 8.4A3.3 3.3 0 1 1 12.3 8.4M3 19.6c0-3.6 2.6-5.7 6-5.7s6 2.1 6 5.7M15.6 5.4a3.2 3.2 0 0 1 0 6M17.4 14.3c2.2.7 3.6 2.5 3.6 5.3',
  travel: 'M20.6 12A8.6 8.6 0 1 1 3.4 12A8.6 8.6 0 1 1 20.6 12M15.8 8.2l-2.2 5.4-5.4 2.2 2.2-5.4z',
  hajj: 'M12 3.4l7.6 3.8v9.6L12 20.6l-7.6-3.8V7.2zM4.4 7.2L12 11l7.6-3.8M12 11v9.6M4.4 10.6l7.6 3.8 7.6-3.8',
  remembrance: 'M12 17.4v3.8M10.4 21.2h3.2',
};

/** A ring of twelve beads, for the remembrance shelf. */
const BEADS = Array.from({ length: 12 }, (_, i) => {
  const turn = (i * Math.PI) / 6;
  return { x: 12 + 6.2 * Math.sin(turn), y: 9.8 - 6.2 * Math.cos(turn) };
});

const STAR = starPath(12, 13.4, 3.7);

/** The glyph for what the card suggests. */
export const KIND_GLYPH: Record<SuggestionKind, HisnGlyph> = {
  afterSalah: 'prayer',
  morning: 'morning',
  evening: 'evening',
  sleep: 'dayNight',
  last: 'book',
  book: 'book',
};

/** The strokes of one glyph, to sit inside an Svg whose units are the 24-unit square. */
export function GlyphPaths({ name, color }: { name: HisnGlyph; color: string }) {
  return (
    <G>
      <Path d={LINES[name]} fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
      {name === 'portal' ? <Path d={STAR} fill={color} /> : null}
      {name === 'remembrance' ? BEADS.map((b, i) => <Circle key={i} cx={b.x} cy={b.y} r={1.5} fill={color} />) : null}
    </G>
  );
}
