export type Target = {
  scope: 'juz' | 'surahs';
  juz: number | null;
  from_chapter: number | null;
  to_chapter: number | null;
  weekly_pace: number | null;
};

export type ProgressRow = {
  verse_key: string;
  chapter: number;
  status: string;
  memorized_at: Date | string | null;
};

export type TargetProgress = {
  total: number;
  memorized: number;
  this_week: number;
  pace_status: 'on_pace' | 'behind' | null;
};

/** First ayah of each juz (1..30) in the standard Madinah mushaf division. */
const JUZ_STARTS: [number, number][] = [
  [1, 1],
  [2, 142],
  [2, 253],
  [3, 93],
  [4, 24],
  [4, 148],
  [5, 82],
  [6, 111],
  [7, 88],
  [8, 41],
  [9, 93],
  [11, 6],
  [12, 53],
  [15, 1],
  [17, 1],
  [18, 75],
  [21, 1],
  [23, 1],
  [25, 21],
  [27, 56],
  [29, 46],
  [33, 31],
  [36, 28],
  [39, 32],
  [41, 47],
  [46, 1],
  [51, 31],
  [58, 1],
  [67, 1],
  [78, 1],
];

/** The juz (1..30) a verse key falls in. */
export function juzOf(verseKey: string): number {
  const [c, v] = verseKey.split(':').map(Number) as [number, number];
  let juz = 1;
  JUZ_STARTS.forEach(([sc, sv], i) => {
    if (c > sc || (c === sc && v >= sv)) juz = i + 1;
  });
  return juz;
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Number of ayat a target covers, given each surah's ayah count (index 0 = surah 1). */
export function scopeTotal(target: Target, verseCounts: number[]): number {
  if (target.scope === 'surahs') {
    let n = 0;
    for (let c = target.from_chapter!; c <= target.to_chapter!; c++) n += verseCounts[c - 1]!;
    return n;
  }
  const start = JUZ_STARTS[target.juz! - 1]!;
  const end = target.juz === 30 ? null : JUZ_STARTS[target.juz!]!;
  let n = 0;
  for (let c = start[0]; c <= (end ? end[0] : 114); c++) {
    const first = c === start[0] ? start[1] : 1;
    const last = end && c === end[0] ? end[1] - 1 : verseCounts[c - 1]!;
    n += Math.max(0, last - first + 1);
  }
  return n;
}

export function targetProgress(
  target: Target,
  rows: ProgressRow[],
  total: number,
  now: Date,
): TargetProgress {
  const inScope = (r: ProgressRow) =>
    target.scope === 'juz'
      ? juzOf(r.verse_key) === target.juz
      : r.chapter >= target.from_chapter! && r.chapter <= target.to_chapter!;
  const since = now.getTime() - WEEK_MS;
  let memorized = 0;
  let thisWeek = 0;
  for (const r of rows) {
    if (r.status !== 'memorized' || !inScope(r)) continue;
    memorized++;
    if (r.memorized_at && new Date(r.memorized_at).getTime() > since) thisWeek++;
  }
  const pace_status =
    target.weekly_pace == null ? null : thisWeek >= target.weekly_pace ? 'on_pace' : 'behind';
  return { total, memorized, this_week: thisWeek, pace_status };
}
