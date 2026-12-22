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
  return fixAyn(s);
}

/** Names the source begins with ʿayn; written `AAumar`, they would lose their capital to the ʿ. */
const AYN_NAMES = ['abdullah', 'umar', 'aishah', 'abbas', 'arafah', 'amr', 'as'];
const AYN_NAME = new RegExp(`\\bAA(${AYN_NAMES.join('|')})\\b`, 'g');

/**
 * The source writes ʿayn as `AA` in transliteration and in names in the English (AAaishah, KaAAbah).
 * A name keeps its capital (ʿAishah, Al-ʿAs); a transliterated word stays as it is (ʿala). The two
 * places that spell ʿAishah another way (Aaishah, 'Aa.ishah) are brought into line.
 */
export function fixAyn(s: string): string {
  return s
    .replace(/'Aa\.ishah\b|\bAaishah\b/g, 'AAaishah')
    .replace(AYN_NAME, (_, name: string) => `ʿ${name.charAt(0).toUpperCase()}${name.slice(1)}`)
    .replace(/AA/g, 'ʿ');
}

/**
 * The source's English as the app shows it: ʿayn written, and the few words the source spells its
 * own way brought into line with the rest of the app and of the book: Surah (`Soorahs`, `soorat
 * Al-Baqarah`), the prayers' names (`Zuhr`, `'Asr`, `'Ishaa`), Ayat al-Kursi (`Aayat ul-Kursee`,
 * `ayat Al-kursiyy`) and Allah (`Allaah` in nine places, `Allah` everywhere else).
 *
 * English only. A transliteration is the du'a's own sounds and is never respelled, and neither are
 * words to be said aloud inside the English (`Allaahu Akbar`, `Subhaanallaah`).
 */
export function fixEnglish(s: string): string {
  return fixAyn(s)
    .replace(/\bsoora[ht](s?)\b/gi, (_, plural: string) => `Surah${plural}`)
    .replace(/\bZuhr\b/g, 'Dhuhr')
    .replace(/'Asr\b/g, 'Asr')
    .replace(/'Ishaa\b/g, 'Isha')
    .replace(/\bAayat ul-Kursee\b|\bayat Al-kursiyy\b/g, 'Ayat al-Kursi')
    .replace(/\bAllaah\b/g, 'Allah');
}

/**
 * Drops each `(` or `)` that has no partner in the string, then tidies the spaces. Used on the edges
 * of a mapped item's text parts, where cutting a quotation around a Quran part leaves one side of
 * its brackets behind.
 */
export function dropUnmatchedBrackets(s: string): string {
  const open: number[] = [];
  const drop = new Set<number>();
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '(') open.push(i);
    else if (s[i] === ')') {
      if (open.length) open.pop();
      else drop.add(i);
    }
  }
  for (const i of open) drop.add(i);
  if (!drop.size) return s;
  return [...s]
    .filter((_, i) => !drop.has(i))
    .join('')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * The basmala's letters as `normaliseForCompare` folds them. Only for comparing at build time, to
 * keep Quran wording out of the du'a text: never drawn, never spoken, never shipped to a screen.
 */
export const BASMALA_FOLDED = 'بسماللهالرحمنالرحيم';

/**
 * True when `ar` holds the basmala, however it is spelled (harakat, alif forms and spaces are
 * folded away). The basmala is Quran wording, so it is never kept as a text part: quran-map.json
 * writes it as a `basmala` part, drawn from the Mushaf like the reader's (ADR 0023).
 */
export function holdsBasmala(ar: string): boolean {
  return normaliseForCompare(ar).includes(BASMALA_FOLDED);
}

/** Removes `((`…`))` only when they wrap the whole string (a trailing full stop may follow). */
export function stripWrappingQuotes(s: string): string {
  const m = /^\(\(([\s\S]*)\)\)([.!،,]?)$/.exec(s);
  if (!m) return s;
  const inner = m[1]!;
  if (inner.includes('((') || inner.includes('))')) return s;
  return inner.trim() + m[2];
}

/**
 * Removes one pair of round brackets that wraps the whole string, as the source prints most adhkar
 * "(…)". Kept: brackets that close before the end ("(He starts with his right foot), then says …"),
 * so only a wrapper whose "(" pairs with the final ")" goes. Punctuation left outside the wrapper is
 * kept; punctuation stranded just inside the opening bracket (item 1's Arabic reads "(.الْحَمْدُ")
 * is dropped. The (( )) quotation marks are stripWrappingQuotes' job and are never touched here.
 */
export function stripWrappingParens(s: string): string {
  const m = /^\s*\(([\s\S]*)\)\s*([.!،,؛]?)\s*$/.exec(s);
  if (!m || s.trimStart().startsWith('((')) return s;
  const inner = m[1]!;
  let depth = 0;
  for (const ch of inner) {
    if (ch === '(') depth++;
    else if (ch === ')' && --depth < 0) return s; // the first "(" closes before the end
  }
  if (depth !== 0) return s;
  const body = inner.trim().replace(/^[.،,]\s*/, '');
  if (!body) return s;
  return /[.!?،؛…]$/.test(body) ? body : body + m[2]; // never ".."
}

/**
 * "(meaning)(note)": 37 meanings and 11 transliterations are two bracketed groups printed back to
 * back, the second a gloss, an instruction or a further dhikr ("(Wear anew …)(shaheed: One who …)").
 * The first group loses its brackets and the second starts its own line, still in brackets, so it
 * reads as an aside. Anything other than exactly two whole groups is returned unchanged.
 */
export function splitBracketedNote(s: string): string {
  const t = s.trim();
  if (!t.startsWith('(') || t.startsWith('((')) return s;
  const groups: string[] = [];
  let depth = 0;
  let start = -1;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i]!;
    if (ch === '(') {
      if (depth++ === 0) start = i;
    } else if (ch === ')') {
      if (--depth < 0) return s;
      if (depth === 0) groups.push(t.slice(start, i + 1));
    } else if (depth === 0 && !/[\s.]/.test(ch)) return s;
  }
  if (depth !== 0 || groups.length !== 2) return s;
  const first = stripWrappingParens(groups[0]!);
  return first === groups[0] ? s : `${first}\n${groups[1]}`;
}

/**
 * Puts a haraka typed apart from its letter back on it: the source's chapter titles 2, 3 and 46 read
 * "دعاء ُلبْس" and "أو ُ غلب", where the damma sits alone before the letter it belongs to. Only a mark
 * standing after whitespace moves, and only onto the Arabic letter that follows it.
 */
export function attachFloatingMarks(s: string): string {
  return s.replace(/(\s)([\u064B-\u0652])\s?([\u0621-\u064A])/g, '$1$3$2');
}

/** ﷺ is the one presentation-form character the book means to use; the rest are copy-paste debris. */
const PRESENTATION_FORM = /[\uFB50-\uFDF9\uFDFB-\uFDFF\uFE70-\uFEFC]/g;

/**
 * Tidies an Arabic chapter title (never dhikr text): presentation-form letters (ﺗﻬ, اﻟﻤﺠ), which look
 * right but break search, become ordinary letters; "و " loses the space that cuts it off its word;
 * no space before "؟" or "،".
 */
export function tidyTitle(s: string): string {
  return s
    .replace(PRESENTATION_FORM, (ch) => ch.normalize('NFKC'))
    .replace(/(^|\s)و\s+(?=[\u0621-\u064A])/g, '$1و')
    .replace(/\s+([؟،])/g, '$1');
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
const TENS: Record<string, number> = {
  ten: 10, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const NUMBER =
  '\\d+|(?:a|one) hundred|hundred|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:-(?:one|two|three|four|five|six|seven|eight|nine))?|ten|one|two|three|four|five|six|seven|eight|nine';

function numberValue(w: string): number {
  if (/^\d+$/.test(w)) return Number(w);
  if (w.endsWith('hundred')) return 100;
  const [tens, unit] = w.split('-');
  return tens! in TENS ? TENS[tens!]! + (unit ? UNITS[unit]! : 0) : UNITS[tens!]!;
}

/** The repeat counts the English states ("once", "twice", "thrice", "seven times", "thirty-three times", "100 times"…), in order. */
export function countHints(en: string): number[] {
  const re = new RegExp(`(?<![\\w-])(?:(once)|(twice)|(thrice)|(${NUMBER})\\s*times)\\b`, 'gi');
  const hits: number[] = [];
  for (const m of en.matchAll(re)) {
    if (m[1]) hits.push(1);
    else if (m[2]) hits.push(2);
    else if (m[3]) hits.push(3);
    else hits.push(numberValue(m[4]!.toLowerCase()));
  }
  return hits;
}

// Arabic count words, after foldArabic (no harakat, ة → ه, alif forms → ا).
const AR_UNITS: Record<string, number> = {
  ثلاث: 3, ثلاثا: 3, ثلاثه: 3, اربع: 4, اربعا: 4, خمس: 5, خمسا: 5, ست: 6, ستا: 6, سبع: 7, سبعا: 7,
  ثماني: 8, ثمانيا: 8, تسع: 9, تسعا: 9, عشر: 10, عشرا: 10,
};
const AR_TENS: Record<string, number> = {
  عشرين: 20, ثلاثين: 30, اربعين: 40, خمسين: 50, ستين: 60, سبعين: 70, ثمانين: 80, تسعين: 90,
};
const AR_HUNDRED = ['مائه', 'مئه', 'مايه'];
const AR_LETTER = '\u0621-\u064A';
const alt = (words: string[]) => words.sort((a, b) => b.length - a.length).join('|');

function foldArabic(s: string): string {
  return s
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي');
}

const AR_COUNT = new RegExp(
  `(?<![${AR_LETTER}])(?:` +
    `(?<cu>${alt(Object.keys(AR_UNITS))}) و(?<ct>${alt(Object.keys(AR_TENS))})` + // ثلاثا وثلاثين
    `|(?<n>${alt([...Object.keys(AR_UNITS), ...Object.keys(AR_TENS), ...AR_HUNDRED])}) (?:مرات|مره|مرار)` + // سبع مرات
    `|(?<once>مره واحده)|(?<twice>مرتين|مرتان)` +
    `|(?<bare>ثلاثا|سبعا|عشرا)` + // (ثلاثاً) on its own
    `)(?![${AR_LETTER}])`,
  'g',
);

/** The repeat counts the Arabic states ("ثلاثاً", "سبع مرات", "مائة مرة", "ثلاثاً وثلاثين"…), in order. */
export function arabicCountHints(ar: string): number[] {
  const hits: number[] = [];
  for (const m of foldArabic(ar).matchAll(AR_COUNT)) {
    const g = m.groups!;
    if (g.cu) hits.push(AR_UNITS[g.cu]! + AR_TENS[g.ct!]!);
    else if (g.n) hits.push(AR_UNITS[g.n] ?? AR_TENS[g.n] ?? 100);
    else if (g.once) hits.push(1);
    else if (g.twice) hits.push(2);
    else hits.push(AR_UNITS[g.bare!]!);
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
