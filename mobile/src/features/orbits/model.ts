import type { Chapter, ProgressCount } from '../../api/types';

/** Ring 0 is closest to the centre: still learning. 1: reviewed this week. 2: this month. 3: older or never. */
export type Ring = 0 | 1 | 2 | 3;
export const RING_COUNT = 4;

export interface OrbitBody {
  chapter: number;
  ring: Ring;
  /** 0.35 (60+ days or never reviewed) to 1 (reviewed today). Drawn as brightness. */
  fresh: number;
  /** Fresh lights are gold; older ones blue-white. */
  gold: boolean;
  /** Has ayat due for review today. */
  due: boolean;
  /** Share of the surah's ayat memorized, 0 to 1. Under 1 draws an arc. */
  share: number;
  memorized: number;
  total: number;
  /** Fixed position on its ring, in radians. The ring itself turns. */
  angle: number;
  /** Radius of the light's core, in points. */
  size: number;
}

export interface OrbitsModel {
  rings: OrbitBody[][];
  count: number;
  /** Days since the most recent review of any surah; null when nothing was ever reviewed. */
  lastReviewDays: number | null;
}

const DAY_MS = 86_400_000;
const FLOOR = 0.35;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** Whole days between an ISO time and now, by local calendar day. */
export function daysSince(iso: string | null, now: Date): number | null {
  if (!iso) return null;
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return null;
  const a = new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime();
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.max(0, Math.round((b - a) / DAY_MS));
}

/** 1 today, falling evenly to 0.35 at 60 days; never reviewed is 0.35. */
export function freshness(days: number | null): number {
  if (days === null) return FLOOR;
  return Math.max(FLOOR, 1 - (days * (1 - FLOOR)) / 60);
}

export function ringOf(c: ProgressCount, days: number | null): Ring {
  if (c.learning > 0) return 0;
  if (days === null) return 3;
  if (days <= 7) return 1;
  if (days <= 30) return 2;
  return 3;
}

/**
 * The sky: one light per surah with memorized or learning ayat, grouped by ring. Pure, so the
 * screen memoises it and the drawing happens once per data change, never per frame.
 */
export function buildOrbits(
  chapters: Record<number, ProgressCount> | undefined,
  dueChapters: ReadonlySet<number>,
  chapterInfo: readonly Pick<Chapter, 'id' | 'versesCount'>[] | undefined,
  now: Date,
): OrbitsModel {
  const rings: OrbitBody[][] = [[], [], [], []];
  const counts = Object.values(chapters ?? {}).filter((c) => c.memorized + c.learning > 0);
  const dense = counts.length >= 60;
  let lastReviewDays: number | null = null;
  for (const c of counts.sort((a, b) => a.key - b.key)) {
    const days = daysSince(c.lastReviewedAt, now);
    if (days !== null && (lastReviewDays === null || days < lastReviewDays)) lastReviewDays = days;
    const total = chapterInfo?.find((ch) => ch.id === c.key)?.versesCount ?? Math.max(1, c.memorized + c.learning);
    const fresh = freshness(days);
    const ring = ringOf(c, days);
    rings[ring].push({
      chapter: c.key,
      ring,
      fresh,
      gold: fresh > 0.75,
      due: dueChapters.has(c.key),
      share: Math.min(1, c.memorized / total),
      memorized: c.memorized,
      total,
      angle: 0,
      size: (dense ? 1.6 : 2.4) + Math.sqrt(total) * (dense ? 0.22 : 0.38),
    });
  }
  // Spread each ring by the golden angle so lights never clump, offset per ring so rings don't line up.
  rings.forEach((ring, r) => ring.forEach((b, i) => (b.angle = (r * 1.3 + i * GOLDEN) % (2 * Math.PI))));
  return { rings, count: counts.length, lastReviewDays };
}

export type GreetingKind = 'empty' | 'back' | 'friday' | 'month' | 'salaam' | 'done';

export function greetingKind(model: OrbitsModel, now: Date, hijriDay: number, done: boolean): GreetingKind {
  if (model.count === 0) return 'empty';
  if (done) return 'done';
  if (model.lastReviewDays !== null && model.lastReviewDays >= 3) return 'back';
  if (now.getDay() === 5) return 'friday';
  if (hijriDay >= 1 && hijriDay <= 3) return 'month';
  return 'salaam';
}

export type StepState = 'done' | 'current' | 'later';
export interface SessionStep {
  kind: 'revise' | 'new';
  state: StepState;
  route?: string;
}

/**
 * Revision before the new lesson, as a teacher would. `newRoute` is the plan portion's route when
 * there is one to learn today, `newDone` when today's portion is finished.
 */
export function sessionSteps(dueCount: number, newRoute: string | null, newDone: boolean, reviewRoute: string): SessionStep[] {
  const revise: SessionStep = { kind: 'revise', state: dueCount > 0 ? 'current' : 'done', route: reviewRoute };
  const steps = [revise];
  if (newDone) steps.push({ kind: 'new', state: 'done' });
  else if (newRoute) steps.push({ kind: 'new', state: dueCount > 0 ? 'later' : 'current', route: newRoute });
  return steps;
}

/** The first step still to do, or null when today is done. */
export const nextStep = (steps: readonly SessionStep[]) => steps.find((s) => s.state !== 'done') ?? null;

/** Where a light sits now, relative to the sky's centre, given its ring radius and the ring's turn. */
export function bodyPoint(b: OrbitBody, radius: number, turn: number) {
  const a = b.angle + turn;
  return { x: Math.cos(a) * radius, y: Math.sin(a) * radius };
}

/** The light nearest a tap, within `reach` points, or null. `turns` are each ring's current rotation. */
export function bodyAt(
  model: OrbitsModel,
  radii: readonly number[],
  turns: readonly number[],
  x: number,
  y: number,
  reach = 22,
): OrbitBody | null {
  let best: OrbitBody | null = null;
  let bestD = reach;
  model.rings.forEach((ring, r) =>
    ring.forEach((b) => {
      const p = bodyPoint(b, radii[r], turns[r]);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }),
  );
  return best;
}
