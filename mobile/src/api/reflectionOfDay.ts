import list from './reflections.json';
import type { Reflection } from './types';

/**
 * The reflection of a date, worked out on the phone exactly as the server does
 * (server/src/reflections/reflections.ts), so Today shows it with no request and offline. The
 * server's answer still replaces it: the foundation can change the list there before an app update.
 */
const ENTRIES: { from: string; to?: string }[] = list.entries;

const EPOCH_MS = Date.UTC(2026, 0, 1);

/** A small seeded random generator (mulberry32): the same seed always gives the same numbers. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The order of entry indexes for one cycle: a Fisher–Yates shuffle seeded by the cycle number. */
function shuffled(n: number, cycle: number): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  const random = mulberry32(cycle * 2654435761 + 0x9e3779b9);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/** The entry order for a cycle; never the same entry two days running across the seam. */
function cycleOrder(n: number, cycle: number): number[] {
  if (n <= 2) return Array.from({ length: n }, (_, i) => i);
  const order = shuffled(n, cycle);
  if (order[0] === shuffled(n, cycle - 1)[n - 1]) [order[0], order[1]] = [order[1], order[0]];
  return order;
}

/** The reflection for a 'YYYY-MM-DD' date, or null for a malformed date. */
export function reflectionOn(date: string, entries: { from: string; to?: string }[] = ENTRIES): Reflection | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const n = entries.length;
  if (!m || n === 0) return null;
  const days = Math.round((Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - EPOCH_MS) / 86_400_000);
  const cycle = Math.floor(days / n);
  const e = entries[cycleOrder(n, cycle)[days - cycle * n]];
  return { from: e.from, to: e.to ?? e.from };
}

/** A reflection's ayahs as one surah's range. */
export type ReflectionRange = { chapter: number; first: number; last: number };

const split = (key: string): [number, number] => {
  const [c, v] = key.split(':').map(Number);
  return [Number.isInteger(c) && c > 0 ? c : 0, Number.isInteger(v) && v > 0 ? v : 0];
};

/** The ayahs of a reflection as one surah's range; chapter 0 when it is malformed. */
export function rangeOf(r: Reflection | null | undefined): ReflectionRange {
  const [chapter, first] = split(r?.from ?? '');
  const [toChapter, last] = split(r?.to ?? '');
  if (!chapter || !first || toChapter !== chapter || last < first) return { chapter: 0, first: 0, last: 0 };
  return { chapter, first, last };
}

/** The calendar date `days` after a 'YYYY-MM-DD' date. */
export function dateAfter(date: string, days: number): string {
  const [y, mo, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, d + days)).toISOString().slice(0, 10);
}
