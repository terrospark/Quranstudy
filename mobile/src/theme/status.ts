import { blend, contrast, withAlpha } from './contrast';

/**
 * Status colours mean the same thing in every theme (green: memorised or known; amber: still
 * learning), so they do not follow the theme's accent. Each is a short ladder of one hue, lightest
 * to darkest: the usual colour is kept wherever it reads, and otherwise the nearest step that does.
 */
export const STATUS_GREEN = '#10A36B';
export const STATUS_AMBER = '#D4A017';

const GREENS = ['#8BE3BC', '#52C093', STATUS_GREEN, '#0B7F53', '#145C43', '#0A3D2C'] as const;
const AMBERS = ['#F2CF6B', '#E0B458', STATUS_AMBER, '#8F6712', '#7A5610', '#5C3F06'] as const;

export type StatusKind = 'memorized' | 'learning';

/**
 * The status colour that reads at `min` on every surface given (4.5 for text, 3 for a graphic or
 * border). Surfaces must be opaque: blend a translucent card over its page first. `wash` is the
 * alpha of the pill drawn behind the text in the same colour (0.14 for a 14% wash), so the colour is
 * judged against what is really behind it.
 */
export function statusInk(kind: StatusKind, surfaces: string | readonly string[], min = 4.5, wash = 0): string {
  const ladder: readonly string[] = kind === 'memorized' ? GREENS : AMBERS;
  const grounds = typeof surfaces === 'string' ? [surfaces] : surfaces;
  const reads = (c: string) => grounds.every((g) => contrast(c, wash > 0 ? blend(withAlpha(c, wash), g) : g) >= min);
  const usual = 2;
  if (reads(ladder[usual]!)) return ladder[usual]!;
  // A light surface needs a darker step, a dark one a lighter step.
  const light = grounds.every((g) => contrast('#000000', g) >= contrast('#FFFFFF', g));
  const step = light ? 1 : -1;
  let last = ladder[usual]!;
  for (let i = usual + step; i >= 0 && i < ladder.length; i += step) {
    last = ladder[i]!;
    if (reads(last)) return last;
  }
  return last;
}
