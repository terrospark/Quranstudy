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
