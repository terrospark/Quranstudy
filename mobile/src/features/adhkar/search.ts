/**
 * Finding things in Ḥiṣn al-Muslim for the book screen's search field: a chapter by its title, or by
 * what its adhkar say (the English meaning, the transliteration, the source line, or the Arabic).
 */
import { normaliseForCompare } from './arabicFold';
import type { HisnChapter } from './types';

export type MatchField = 'title' | 'meaning' | 'translit' | 'source' | 'arabic';

export interface ChapterMatch {
  chapter: HisnChapter;
  /** Where the query was found; a title match outranks the rest. */
  field: MatchField;
  /**
   * About 60 characters of the matching English text, cut on word boundaries with "…" where it was
   * trimmed. Only for `meaning`, `translit` and `source`: Arabic dhikr text is never cut up.
   */
  snippet?: string;
}

const foldEn = (s: string) => s.toLocaleLowerCase('en').replace(/\s+/g, ' ').trim();

/**
 * Letters an Urdu or Persian keyboard types for their Arabic look-alikes: keheh for kaf, Farsi yeh
 * for yeh, heh goal, heh doachashmee and heh with yeh above for heh. Search only: the shared fold
 * also drives the build's Quran checks, which must stay exact.
 */
const KEYBOARD_LETTERS: Record<string, string> = { '\u06A9': '\u0643', '\u06CC': '\u064A', '\u06C1': '\u0647', '\u06BE': '\u0647', '\u06C0': '\u0647' };
const foldKeyboard = (s: string) => s.replace(/[\u06A9\u06CC\u06C1\u06BE\u06C0]/g, (c) => KEYBOARD_LETTERS[c]!);

/** Latin letters the book's English uses with a mark, for engines whose `normalize` cannot split them. */
const PLAIN_LATIN: Record<string, string> = { ā: 'a', ī: 'i', ū: 'u', ē: 'e', ō: 'o', ḥ: 'h', ṣ: 's', ḍ: 'd', ṭ: 't', ẓ: 'z', ġ: 'g', š: 's' };

/**
 * English or transliteration folded for matching: lower case, accents dropped (ā → a), the ʿayn and
 * hamza marks, apostrophes, backticks and hyphens removed, runs of spaces made one. Never shown.
 */
function foldLatin(s: string): string {
  let t = s.toLocaleLowerCase('en').replace(/[āīūēōḥṣḍṭẓġš]/g, (c) => PLAIN_LATIN[c]!);
  try {
    t = t.normalize('NFD').replace(/\p{M}/gu, '');
  } catch {
    // An engine without `normalize` or Unicode property escapes keeps the table's result.
  }
  return t.replace(/[ʿʾʻʼ'’‘`\-‐‑–]/g, '').replace(/\s+/g, ' ').trim();
}

/** Transliteration spells one vowel several ways (kareem / karim, tawba / tauba): fold the doubled ones. */
const foldTranslit = (s: string) =>
  foldLatin(s)
    .replace(/aa/g, 'a')
    .replace(/ii|ee/g, 'i')
    .replace(/uu|oo/g, 'u');

/** One English-ish string of an item, folded for matching, with where each of its words starts. */
interface Entry {
  words: string[]; // the original text, split on whitespace
  folded: string; // each word folded, joined by one space
  starts: number[]; // offset of each word in `folded`
  squashed: string; // the folded words run together, for transliteration, where spaces and hyphens are loose
  squashStarts: number[]; // offset of each word in `squashed`
}

type LatinField = 'meaning' | 'translit' | 'source';

interface ChapterIndex {
  meaning: Entry[];
  translit: Entry[];
  source: Entry[];
  arabic: string[]; // one per item, folded; built the first time an Arabic query asks
}

const toEntry = (text: string, fold: (s: string) => string): Entry => {
  const words = text.split(/\s+/).filter(Boolean);
  const folded: string[] = [];
  const starts: number[] = [];
  const squashStarts: number[] = [];
  let at = 0;
  let squash = 0;
  for (const w of words) {
    const f = fold(w);
    starts.push(at);
    squashStarts.push(squash);
    folded.push(f);
    at += f.length + 1;
    squash += f.length;
  }
  return { words, folded: folded.join(' '), starts, squashed: folded.join(''), squashStarts };
};

const indexes = new WeakMap<HisnChapter, ChapterIndex>();

function indexOf(chapter: HisnChapter): ChapterIndex {
  let ix = indexes.get(chapter);
  if (ix) return ix;
  const meaning: Entry[] = [];
  const translit: Entry[] = [];
  const source: Entry[] = [];
  for (const item of chapter.items) {
    const en: string[] = [];
    const tr: string[] = [];
    for (const p of item.parts) {
      if (p.kind !== 'text') continue;
      en.push(p.en);
      if (p.translit) tr.push(p.translit);
    }
    meaning.push(toEntry(en.join(' '), foldLatin));
    translit.push(toEntry(tr.join(' '), foldTranslit));
    source.push(toEntry(item.source?.en ?? '', foldLatin));
  }
  ix = { meaning, translit, source, arabic: [] };
  indexes.set(chapter, ix);
  return ix;
}

function arabicOf(chapter: HisnChapter, ix: ChapterIndex): string[] {
  if (ix.arabic.length === 0 && chapter.items.length > 0) {
    ix.arabic = chapter.items.map((item) =>
      normaliseForCompare(foldKeyboard(item.parts.map((p) => (p.kind === 'text' ? p.ar : '')).join(' '))),
    );
  }
  return ix.arabic;
}

const SNIPPET_CHARS = 60;
const LEAD_CHARS = 18; // how much text before the match the snippet may keep

/** The words of `entry` around the match at `at` (an offset into `starts`' text), trimmed with "…". */
function snippetAround(entry: Entry, starts: number[], at: number, length: number): string {
  const { words } = entry;
  let first = 0;
  while (first + 1 < starts.length && starts[first + 1]! <= at) first++;
  let last = first;
  while (last + 1 < starts.length && starts[last + 1]! < at + length) last++;
  // A little lead-in before the match, then enough after it to fill the line.
  let from = first;
  let lead = 0;
  while (from > 0 && lead + words[from - 1]!.length + 1 <= LEAD_CHARS) {
    from--;
    lead += words[from]!.length + 1;
  }
  let to = last;
  let size = words.slice(from, to + 1).join(' ').length;
  while (to + 1 < words.length && size < SNIPPET_CHARS) {
    to++;
    size += words[to]!.length + 1;
  }
  // Short of the end of the text: use the spare room for more lead-in.
  while (from > 0 && size + words[from - 1]!.length + 1 <= SNIPPET_CHARS) {
    from--;
    size += words[from]!.length + 1;
  }
  return `${from > 0 ? '… ' : ''}${words.slice(from, to + 1).join(' ')}${to + 1 < words.length ? ' …' : ''}`;
}

const FIELD_ORDER: readonly LatinField[] = ['meaning', 'translit', 'source'];
const RANK: Record<MatchField, number> = { title: 0, meaning: 1, translit: 2, source: 3, arabic: 4 };

/**
 * The chapters `query` finds, each with where it was found. A chapter's English title is matched
 * with case and runs of spaces ignored; its Arabic title once both sides are folded (harakat, hamza
 * forms and spaces ignored: titles are not Quran; Urdu and Persian keyboard letters read as their
 * Arabic look-alikes). Failing that, the English meaning of its adhkar, their transliteration (accents,
 * ʿayn, hyphens and doubled vowels ignored), their source line, and, when the query is in Arabic, the
 * dhikr text itself. Title matches come first, then meaning, transliteration, source and Arabic, each
 * group in the order given. An empty query returns every chapter as a title match, in a new array.
 */
export function searchChapters(chapters: readonly HisnChapter[], query: string): ChapterMatch[] {
  const en = foldEn(query);
  if (en === '') return chapters.map((chapter) => ({ chapter, field: 'title' }));
  const ar = normaliseForCompare(foldKeyboard(query));
  const arabicQuery = /[\u0600-\u06FF]/.test(query);
  const latin = arabicQuery ? '' : foldLatin(query);
  const translit = arabicQuery ? '' : foldTranslit(query);

  const found: { match: ChapterMatch; at: number }[] = [];
  chapters.forEach((chapter, at) => {
    if (foldEn(chapter.titleEn).includes(en) || (ar !== '' && normaliseForCompare(chapter.titleAr).includes(ar))) {
      found.push({ match: { chapter, field: 'title' }, at });
      return;
    }
    const ix = indexOf(chapter);
    if (latin !== '') {
      for (const field of FIELD_ORDER) {
        // Transliteration is matched with spaces and hyphens ignored ("lillahil lathee" = "lillahil-lathee").
        const loose = field === 'translit';
        const q = loose ? translit.replace(/ /g, '') : latin;
        for (const entry of ix[field]) {
          const hit = (loose ? entry.squashed : entry.folded).indexOf(q);
          if (hit >= 0) {
            const snippet = snippetAround(entry, loose ? entry.squashStarts : entry.starts, hit, q.length);
            found.push({ match: { chapter, field, snippet }, at });
            return;
          }
        }
      }
    }
    if (ar !== '' && arabicOf(chapter, ix).some((t) => t.includes(ar))) {
      found.push({ match: { chapter, field: 'arabic' }, at });
    }
  });
  found.sort((a, b) => RANK[a.match.field] - RANK[b.match.field] || a.at - b.at);
  return found.map((f) => f.match);
}
