import { normaliseForCompare } from '../../src/features/adhkar/arabicFold';

// Pure text functions for scripts/build-hisn.ts (tested in src/features/adhkar/__tests__/transform.test.ts).

/** Strips the BOM and control characters (raw newlines become spaces), collapses whitespace, trims. */
export function cleanText(s: string): string {
  return s
    .replace(/\uFEFF/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The source writes ʿayn as `AA` (`AAala`); that is the only change. Empty → null. */
export function fixTranslit(s: string | null): string | null {
  if (!s) return null;
  return s.replace(/AA/g, 'ʿ');
}

/** Removes `((`…`))` only when they wrap the whole string (a trailing full stop may follow). */
export function stripWrappingQuotes(s: string): string {
  const m = /^\(\(([\s\S]*)\)\)([.!،,]?)$/.exec(s);
  if (!m) return s;
  const inner = m[1]!;
  if (inner.includes('((') || inner.includes('))')) return s;
  return inner.trim() + m[2];
}

/** The contents of each ﴿…﴾ in order. An unclosed ﴿ runs to the end of the string. */
export function quranSpans(ar: string): string[] {
  const spans: string[] = [];
  let i = ar.indexOf('﴿');
  while (i !== -1) {
    const end = ar.indexOf('﴾', i + 1);
    spans.push(ar.slice(i + 1, end === -1 ? undefined : end));
    if (end === -1) break;
    i = ar.indexOf('﴿', end + 1);
  }
  return spans;
}

const UNITS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
const TENS: Record<string, number> = { ten: 10, twenty: 20, thirty: 30, forty: 40, fifty: 50 };
const NUMBER =
  '\\d+|(?:a|one) hundred|hundred|(?:twenty|thirty|forty|fifty)(?:-(?:one|two|three|four|five|six|seven|eight|nine))?|ten|one|two|three|four|five|six|seven|eight|nine';

function numberValue(w: string): number {
  if (/^\d+$/.test(w)) return Number(w);
  if (w.endsWith('hundred')) return 100;
  const [tens, unit] = w.split('-');
  return tens! in TENS ? TENS[tens!]! + (unit ? UNITS[unit]! : 0) : UNITS[tens!]!;
}

/** The repeat counts the English states ("once", "twice", "thrice", "seven times", "thirty-three times", "100 times"…), in order. */
export function countHints(en: string): number[] {
  const re = new RegExp(`(?<![\\w-])(?:(once)|(twice)|(thrice)|(${NUMBER})\\s+times)\\b`, 'gi');
  const hits: number[] = [];
  for (const m of en.matchAll(re)) {
    if (m[1]) hits.push(1);
    else if (m[2]) hits.push(2);
    else if (m[3]) hits.push(3);
    else hits.push(numberValue(m[4]!.toLowerCase()));
  }
  return hits;
}

/**
 * `normaliseForCompare` plus two spelling folds, for checking the book's ﴿…﴾ spans against QF
 * imlaei words only: the book writes some words in the older spelling (السموات, يؤوده) where
 * imlaei writes السماوات, يئوده, so every alif is dropped and hamza seats ؤ ئ fold to ء.
 */
export function spellingFold(s: string): string {
  return normaliseForCompare(s).replace(/ا/g, '').replace(/[ؤئ]/g, 'ء');
}

/**
 * The item array of a hisnmuslim API file (`{ "<title>": [ … ] }`). The title key is not read: in
 * chapter 126's file it holds a raw newline and loses its closing quote, so the array is cut out
 * from the bracket that opens its line.
 */
export function parseHisnFile(raw: string): unknown[] {
  const text = raw.replace(/^\uFEFF/, '');
  const open = /[\r\n][ \t]*\[/.exec(text);
  const close = text.lastIndexOf(']');
  if (!open || close < open.index) throw new Error('no item array found');
  return JSON.parse(text.slice(text.indexOf('[', open.index), close + 1)) as unknown[];
}
