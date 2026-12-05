import { juzOf } from './target.js';

export type Strength = 'firm' | 'steady' | 'revise';

export interface ProfileAyah {
  verse_key: string;
  chapter: number;
  status: 'learning' | 'memorized';
  box: number;
  next_review_on: string | null;
  memorized_at: string | null;
  updated_at: string;
}

export interface Milestone {
  key: string;
  earned_at: string | null;
  have: number;
  need: number;
}

/** First 10 characters of an ISO timestamp: YYYY-MM-DD. */
function day(iso: string): string {
  return iso.slice(0, 10);
}

/** When an ayah was memorized, falling back to its last update. */
function memorizedOn(row: ProfileAyah): string {
  return row.memorized_at ?? row.updated_at;
}

function latest(dates: string[]): string | null {
  let max: string | null = null;
  for (const d of dates) if (max === null || d > max) max = d;
  return max;
}

/**
 * How firmly each chapter is held. Revise if any memorized ayah is overdue;
 * firm if every memorized ayah is box 4 or higher; otherwise steady.
 * Chapters with no memorized ayat are left out.
 */
export function chapterStrength(rows: ProfileAyah[], today: string): Record<number, Strength> {
  const out: Record<number, Strength> = {};
  for (const row of rows) {
    if (row.status !== 'memorized') continue;
    const overdue = row.next_review_on !== null && row.next_review_on < today;
    const current = out[row.chapter] ?? 'firm';
    if (overdue || current === 'revise') out[row.chapter] = 'revise';
    else if (row.box < 4 || current === 'steady') out[row.chapter] = 'steady';
    else out[row.chapter] = 'firm';
  }
  return out;
}

/** Ayat in each of the 30 juz. */
export function juzSizes(verseCounts: number[]): number[] {
  const sizes = new Array<number>(30).fill(0);
  verseCounts.forEach((count, i) => {
    for (let v = 1; v <= count; v++) sizes[juzOf(`${i + 1}:${v}`) - 1]! += 1;
  });
  return sizes;
}

const NAMED_CHAPTERS: Record<string, number> = { al_fatihah: 1, al_mulk: 67 };
const NAMED_JUZ: Record<string, number> = { juz_amma: 30, juz_tabarak: 29 };
const AYAT_COUNTS: Record<string, number> = { ayat_100: 100, ayat_1000: 1000 };
const ORDER = [
  'first_surah',
  'al_fatihah',
  'ayat_100',
  'al_mulk',
  'juz_amma',
  'ayat_1000',
  'juz_tabarak',
];

/** Group's milestone: earned (dated by its last ayah) once have reaches need. */
function complete(key: string, dates: string[], need: number): Milestone {
  const have = dates.length;
  const earned = have >= need ? latest(dates) : null;
  return { key, earned_at: earned === null ? null : day(earned), have, need };
}

function push(map: Map<number, string[]>, key: number, value: string): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

/** Milestones in display order, earned or not, from the ayat memorized right now. */
export function milestones(rows: ProfileAyah[], verseCounts: number[]): Milestone[] {
  const memorized = rows.filter((r) => r.status === 'memorized');
  const byChapter = new Map<number, string[]>();
  const byJuz = new Map<number, string[]>();
  for (const row of memorized) {
    const on = memorizedOn(row);
    push(byChapter, row.chapter, on);
    push(byJuz, juzOf(row.verse_key), on);
  }
  const sizes = juzSizes(verseCounts);
  const all = memorized.map(memorizedOn).sort();

  const chapterDone = [...byChapter.entries()]
    .filter(([c, dates]) => dates.length >= verseCounts[c - 1]!)
    .map(([, dates]) => latest(dates)!)
    .sort();

  const fixed = ORDER.map((key): Milestone => {
    if (key === 'first_surah') {
      const first = chapterDone[0];
      return { key, earned_at: first ? day(first) : null, have: first ? 1 : 0, need: 1 };
    }
    if (key in NAMED_CHAPTERS) {
      const c = NAMED_CHAPTERS[key]!;
      return complete(key, byChapter.get(c) ?? [], verseCounts[c - 1]!);
    }
    if (key in NAMED_JUZ) {
      const j = NAMED_JUZ[key]!;
      return complete(key, byJuz.get(j) ?? [], sizes[j - 1]!);
    }
    const need = AYAT_COUNTS[key]!;
    const nth = all[need - 1];
    return { key, earned_at: nth ? day(nth) : null, have: Math.min(all.length, need), need };
  });

  const otherJuz: Milestone[] = [];
  for (let j = 1; j <= 28; j++) {
    const m = complete(`juz_${j}`, byJuz.get(j) ?? [], sizes[j - 1]!);
    if (m.earned_at !== null) otherJuz.push(m);
  }

  const total = verseCounts.reduce((a, b) => a + b, 0);
  return [...fixed, ...otherJuz, complete('hafiz', all, total)];
}

/** The day memorizing began: earliest memorized ayah, else earliest learning one. */
export function memorizingSince(rows: ProfileAyah[]): string | null {
  const memorized = rows.filter((r) => r.status === 'memorized').map(memorizedOn);
  const pool = memorized.length > 0 ? memorized : rows.map((r) => r.updated_at);
  const first = pool.sort()[0];
  return first ? day(first) : null;
}
