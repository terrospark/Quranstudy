export type Portion = { from: string; to: string; keys: string[] };

const POSITION = /^(\d{1,3}):(\d{1,3})$/;

function parse(position: string, verseCounts: number[]): [number, number] | null {
  const m = POSITION.exec(position);
  if (!m) return null;
  const surah = Number(m[1]);
  const verse = Number(m[2]);
  const count = verseCounts[surah - 1];
  if (surah < 1 || surah > verseCounts.length || count === undefined) return null;
  if (verse < 1 || verse > count) return null;
  return [surah, verse];
}

/** A valid `c:v` position, or '1:1' for anything missing, malformed or out of range. */
export function normalizePosition(
  position: string | null | undefined,
  verseCounts: number[],
): string {
  if (!position) return '1:1';
  return parse(position, verseCounts) ? position : '1:1';
}

/** The ayah after `to`, wrapping from the last ayah of the Quran to 1:1. */
export function nextPosition(to: string, verseCounts: number[]): string {
  const [surah, verse] = parse(to, verseCounts) ?? [1, 1];
  const count = verseCounts[surah - 1] ?? 1;
  if (verse < count) return `${surah}:${verse + 1}`;
  return surah < verseCounts.length ? `${surah + 1}:1` : '1:1';
}

/** The next `amount` ayahs from `position`, crossing surahs and wrapping at the end. */
export function ayahPortion(position: string, amount: number, verseCounts: number[]): Portion {
  const from = normalizePosition(position, verseCounts);
  const keys: string[] = [];
  let cur = from;
  for (let i = 0; i < Math.max(1, Math.floor(amount)); i++) {
    keys.push(cur);
    cur = nextPosition(cur, verseCounts);
  }
  return { from, to: keys[keys.length - 1] ?? from, keys };
}

/** A portion made of whole mushaf pages, given each page's verse keys in order. */
export function pagePortion(pages: string[][]): Portion {
  const keys = pages.flat();
  return { from: keys[0] ?? '1:1', to: keys[keys.length - 1] ?? '1:1', keys };
}

/** `amount` consecutive numbers from `first`, counting 1..max and wrapping from `max` to 1. */
export function wrapRange(first: number, amount: number, max: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < Math.max(1, Math.floor(amount)); i++) out.push(((first - 1 + i) % max) + 1);
  return out;
}

/** How many groups (mushaf pages, juz) have every one of their ayat ticked. */
export function groupsDone(groups: string[][], ticked: ReadonlySet<string>): number {
  return groups.filter((g) => g.every((k) => ticked.has(k))).length;
}

export type Way = 'read' | 'memorize';

/**
 * The way that completed the day: the one already recorded, else whichever slice is finished now.
 * A recorded way is never changed, so finishing the second way later is only extra.
 */
export function firstCompleted(
  recorded: Way | null,
  finished: { read: boolean; memorize: boolean },
): Way | null {
  if (recorded) return recorded;
  if (finished.read) return 'read';
  if (finished.memorize) return 'memorize';
  return null;
}

/**
 * The juz of each ayah in a run that follows the Quran's order. Ayat between two ends that share a
 * juz share it too, so a page of ayat costs a handful of lookups instead of one per ayah.
 */
export async function juzOfKeys(
  given: string[],
  juzOf: (key: string) => Promise<number>,
): Promise<Map<string, number>> {
  // Whatever order the caller has them in, look them up in the Quran's order.
  const at = (k: string) => k.split(':').map(Number) as [number, number];
  const keys = [...new Set(given)].sort((a, b) => {
    const [ac, av] = at(a);
    const [bc, bv] = at(b);
    return ac - bc || av - bv;
  });
  const out = new Map<string, number>();
  const known = new Map<string, number>();
  const look = async (k: string) => {
    if (!known.has(k)) known.set(k, await juzOf(k));
    return known.get(k)!;
  };
  async function fill(from: number, to: number): Promise<void> {
    if (from > to) return;
    const a = await look(keys[from]!);
    const b = await look(keys[to]!);
    if (a === b) {
      for (let i = from; i <= to; i++) out.set(keys[i]!, a);
      return;
    }
    if (to - from <= 1) {
      out.set(keys[from]!, a);
      out.set(keys[to]!, b);
      return;
    }
    const mid = Math.floor((from + to) / 2);
    await fill(from, mid);
    await fill(mid + 1, to);
  }
  await fill(0, keys.length - 1);
  return out;
}
