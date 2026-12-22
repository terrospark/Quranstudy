import { chapterFor } from './chapters';
import { buildFrom, spellFrom, type PutBack } from './forms';
import { PRACTICE, practiceFor, type Drill } from './practice';
import { ROUTE } from './route';
import type { Climbs } from './routeStore';
import { mixed, seedOf } from './shuffle';
import { STEADY_DAYS } from './steadyDays';

/**
 * Steadying (ADR 0022): a rung the Learner has climbed comes back after 1, 3, 7, 21, 60 and 120 days as a
 * few mixed questions, so what was learned is met again before it fades. It is only ever offered:
 * nothing is locked, nothing is counted against the Learner, and it never joins Review (ADR 0002),
 * which is for words of the Quran.
 */
export const DAY_MS = 24 * 60 * 60 * 1000;
export const STEADY_CAP = 5;
/**
 * Two for each rung due. With one, a single lucky answer sent a rung three weeks away; both must be
 * right for the wait to grow.
 */
export const STEADY_QUESTIONS = 10;

/** When a rung next falls due; the longest wait repeats. A rung missed last time is due the next day. */
export function dueAt(climb: { at: number; n: number; again?: boolean }): number | null {
  const days = STEADY_DAYS[Math.min(climb.n, STEADY_DAYS.length - 1)];
  if (days === undefined) return null;
  return climb.at + (climb.again ? 1 : days) * DAY_MS;
}

/**
 * The rungs due now, longest overdue first, at most `cap`. A time in the future (the phone's
 * clock was moved) is simply not due yet.
 */
export function dueRungs(climbs: Climbs, now: number, cap: number = STEADY_CAP): string[] {
  const order = (id: string) => ROUTE.findIndex((w) => w.id === id);
  return Object.entries(climbs)
    .map(([id, climb]) => ({ id, due: dueAt(climb) }))
    .filter((r): r is { id: string; due: number } => r.due !== null && Number.isFinite(r.due) && r.due <= now && order(r.id) >= 0)
    .sort((a, b) => a.due - b.due || order(a.id) - order(b.id))
    .slice(0, cap)
    .map((r) => r.id);
}

export interface SteadyQuestion {
  rungId: string;
  drill: Drill;
}

/**
 * Ten questions across the due rungs, taken in turn so every rung is asked twice when it has two
 * to ask and five or fewer rungs are due. `seed` (the day) moves which of a rung's questions come up.
 */
export function steadyQuestions(rungIds: readonly string[], seed: number): SteadyQuestion[] {
  const pools = rungIds
    .map((rungId) => {
      const own = PRACTICE[rungId] ?? [];
      return { rungId, drills: own.length > 0 ? own : practiceFor(rungId) };
    })
    .filter((p) => p.drills.length > 0);
  if (pools.length === 0) return [];
  const start = Math.abs(Math.trunc(seed));
  const total = Math.min(
    STEADY_QUESTIONS,
    pools.reduce((n, p) => n + p.drills.length, 0),
  );
  const out: SteadyQuestion[] = [];
  for (let round = 0; out.length < total; round++) {
    for (const p of pools) {
      if (out.length >= total) break;
      if (round >= p.drills.length) continue;
      out.push({ rungId: p.rungId, drill: p.drills[(start + round) % p.drills.length] });
    }
  }
  return out;
}

/** One thing asked while steadying: a question to choose in, or a line to put back together. */
export type SteadyItem = { rungId: string; drill: Drill; task?: undefined } | { rungId: string; task: PutBack; drill?: undefined };

/** Every third item is made by the Learner rather than chosen, where the rung has something to make. */
const MAKE_EVERY = 3;

/**
 * The questions as they are asked (ADR 0029). The same rung met again in three weeks must not be
 * the same taps, so the options move on every visit, and every third item is a sentence or a
 * word to put back together instead.
 */
export function steadySet(rungIds: readonly string[], seed: number, visit: number): SteadyItem[] {
  const start = Math.abs(Math.trunc(seed));
  const used = new Set<string>();
  return steadyQuestions(rungIds, seed).map(({ rungId, drill }, k): SteadyItem => {
    if ((start + k) % MAKE_EVERY === MAKE_EVERY - 1) {
      const chapter = chapterFor(rungId);
      const builds = buildFrom(rungId, chapter?.examples ?? []);
      const spells = spellFrom(rungId, chapter?.words ?? []);
      const [one, other] = (start + k) % 2 === 0 ? [builds, spells] : [spells, builds];
      const pool = [...one, ...other].filter((t) => !used.has(t.id));
      const from = pool.filter((t) => t.kind === pool[0]?.kind);
      if (from.length > 0) {
        const task = from[start % from.length];
        used.add(task.id);
        return { rungId, task };
      }
    }
    return { rungId, drill: visit === 0 ? drill : mixed(drill, seedOf(drill.id) + visit) };
  });
}

/** Whole days since 1970 on this phone: the seed that changes the questions from day to day. */
export const dayOf = (now: number) => Math.floor(now / DAY_MS);
