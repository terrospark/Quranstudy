import { PRACTICE, practiceFor, type Drill } from './practice';
import { ROUTE } from './route';
import type { Climbs } from './routeStore';
import { STEADY_DAYS } from './steadyDays';

/**
 * Steadying (ADR 0022): a rung the Learner has climbed comes back after 1, 3, 7 and 21 days as a
 * few mixed questions, so what was learned is met again before it fades. It is only ever offered:
 * nothing is locked, nothing is counted against the Learner, and it never joins Review (ADR 0002),
 * which is for words of the Quran.
 */
export const DAY_MS = 24 * 60 * 60 * 1000;
export const STEADY_CAP = 5;
export const STEADY_QUESTIONS = 5;

/** When a rung next falls due, or null once it rests. A rung missed last time is due the next day. */
export function dueAt(climb: { at: number; n: number; again?: boolean }): number | null {
  const days = STEADY_DAYS[climb.n];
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
 * Five questions across the due rungs, taken in turn so every rung is asked at least once when
 * there are five or fewer. `seed` (the day) moves which of a rung's questions come up.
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

/** Whole days since 1970 on this phone: the seed that changes the questions from day to day. */
export const dayOf = (now: number) => Math.floor(now / DAY_MS);
