import { wordAudioUrl, QF_AUDIO_BASE_URL } from '../audioUrls.js';
import {
  blockOfVerse,
  INDEX_BLOCK,
  PLAIN,
  TRANSLATION_IDS,
  verseIdOf,
  versesInSurah,
  WORD_MEANINGS_ID,
  WORD_SOUNDS_ID,
  type Block,
  type Row,
} from '../../qf/sync/resources.js';

/** Reads one block of a synced resource; null when the copy does not hold it. */
export type ReadBlock = (resource: string, block: number) => Promise<Block | null>;

export interface LocalQuery {
  translations: number[];
  mushaf: 1 | 7;
  page: number;
  perPage: number;
}

export interface VersesBody {
  verses: Row[];
  pagination: {
    per_page: number;
    current_page: number;
    next_page: number | null;
    total_pages: number;
    total_records: number;
  };
}

/** Names as Quran Foundation's own verse responses give them. */
const TRANSLATION_NAMES: Record<number, string> = {
  19: 'M. Pickthall',
  20: 'Saheeh International',
  22: 'A. Yusuf Ali',
  84: 'T. Usmani',
  85: 'M.A.S. Abdel Haleem',
  115: 'Abubakar Mahmood Jummi',
  203: 'Al-Hilali & Khan',
};

/**
 * The 16-line IndoPak print starts seven juz at another ayah than the Madani print. The synced copy
 * only has the Madani juz, so these ayat, which Quran Foundation counts in the other juz when asked
 * for this print, are listed here: first ayah, last ayah, juz.
 */
const INDOPAK_JUZ: readonly (readonly [string, string, number])[] = [
  ['3:92', '3:92', 4],
  ['5:82', '5:82', 6],
  ['9:93', '9:93', 10],
  ['15:1', '15:1', 13],
  ['27:56', '27:59', 19],
  ['29:45', '29:45', 21],
  ['36:22', '36:27', 23],
];
const indopakJuz = (verseId: number): number | undefined =>
  INDOPAK_JUZ.find(([a, b]) => verseId >= verseIdOf(a)! && verseId <= verseIdOf(b)!)?.[2];

/** Only English word meanings are kept, and only these translations; anything else is read live. */
export const canServe = (language: string, translations: readonly number[]): boolean =>
  language === 'en' &&
  translations.every((id) => (TRANSLATION_IDS as readonly number[]).includes(id));

/** Thrown when the copy is missing part of an ayah: the request is then read live instead. */
export class IncompleteCopy extends Error {}

const byNumber = (rows: readonly Row[] | undefined, field: string): Map<number, Row> => {
  const out = new Map<number, Row>();
  for (const row of rows ?? []) out.set(row[field] as number, row);
  return out;
};

/** A word can have several meanings listed; the one with the lowest priority number is shown. */
function meanings(rows: readonly Row[] | undefined): Map<number, Row> {
  const out = new Map<number, Row>();
  for (const row of rows ?? []) {
    const id = row.word_id as number;
    const held = out.get(id);
    if (!held || rank(row) < rank(held)) out.set(id, row);
  }
  return out;
}
const rank = (row: Row): number => (typeof row.priority === 'number' ? row.priority : Infinity);

/**
 * Builds the same verse responses as Quran Foundation's Content API from the synced copy. Text is
 * copied over as it is stored, never joined, trimmed or corrected.
 */
export class LocalContent {
  constructor(private readonly read: ReadBlock) {}

  async byPage(page: number, q: LocalQuery): Promise<VersesBody> {
    const index = await this.block(`mushafs:${q.mushaf}`, INDEX_BLOCK);
    const row = index.mushaf_page?.find((p) => p.page_number === page);
    if (!row) throw new IncompleteCopy();
    const body = await this.range(row.first_verse_id as number, row.last_verse_id as number, q);
    // For a page, Quran Foundation reports the page's own ayah count here, not the number asked for.
    return { ...body, pagination: { ...body.pagination, per_page: body.pagination.total_records } };
  }

  async byChapter(chapter: number, q: LocalQuery): Promise<VersesBody> {
    const first = verseIdOf(`${chapter}:1`);
    if (first === null) throw new IncompleteCopy();
    return this.range(first, first + versesInSurah(chapter) - 1, q);
  }

  async byKey(key: string, q: Omit<LocalQuery, 'page' | 'perPage'>): Promise<{ verse: Row }> {
    const id = verseIdOf(key);
    if (id === null) throw new IncompleteCopy();
    return { verse: (await this.verses(id, id, q))[0]! };
  }

  private async range(first: number, last: number, q: LocalQuery): Promise<VersesBody> {
    const total = last - first + 1;
    const pages = Math.ceil(total / q.perPage);
    const from = first + (q.page - 1) * q.perPage;
    const to = Math.min(last, from + q.perPage - 1);
    return {
      verses: from > last ? [] : await this.verses(from, to, q),
      pagination: {
        per_page: q.perPage,
        current_page: q.page,
        next_page: q.page < pages ? q.page + 1 : null,
        total_pages: pages,
        total_records: total,
      },
    };
  }

  private async block(resource: string, block: number): Promise<Block> {
    const found = await this.read(resource, block);
    if (!found) throw new IncompleteCopy();
    return found;
  }

  private async verses(
    from: number,
    to: number,
    q: Omit<LocalQuery, 'page' | 'perPage'>,
  ): Promise<Row[]> {
    const out: Row[] = [];
    for (let at = blockOfVerse(from); at <= blockOfVerse(to); at += 1) {
      const [core, glyphs, uthmani, print, english, sounds, ...translations] = await Promise.all([
        this.block('quran_core:1', at),
        this.block('mushafs:1', at),
        this.block('mushafs:4', at),
        this.block(`mushafs:${q.mushaf}`, at),
        this.block(`word_by_word_translations:${WORD_MEANINGS_ID}`, at),
        this.block(`word_by_word_transliterations:${WORD_SOUNDS_ID}`, at),
        ...q.translations.map((id) => this.block(`translations:${id}`, at)),
      ]);
      const glyph = byNumber(glyphs.mushaf_word, 'word_id');
      const text = byNumber(uthmani.mushaf_word, 'word_id');
      const place = byNumber(print.mushaf_word, 'word_id');
      const meaning = meanings(english[PLAIN]);
      const sound = byNumber(sounds[PLAIN], 'word_id');
      const translated = translations.map((t) => byNumber(t[PLAIN], 'verse_id'));
      const wordsOf = new Map<number, Row[]>();
      // Counted from the print, so a word missing from the word list itself is noticed too.
      const printed = new Map<number, number>();
      for (const w of glyph.values()) {
        const id = w.verse_id as number;
        printed.set(id, (printed.get(id) ?? 0) + 1);
      }
      for (const word of core.word ?? []) {
        const id = word.verse_id as number;
        if (id < from || id > to) continue;
        const g = glyph.get(word.id as number);
        const u = text.get(word.id as number);
        const p = place.get(word.id as number);
        if (!g || !u || !p) throw new IncompleteCopy();
        const m = meaning.get(word.id as number);
        const s = sound.get(word.id as number);
        const built: Row = {
          id: word.id,
          position: word.position,
          audio_url:
            word.char_type_name === 'word'
              ? wordAudioUrl(`${QF_AUDIO_BASE_URL}/`, word.location)
              : null,
          char_type_name: word.char_type_name,
          text_uthmani: u.text,
          text_uthmani_tajweed: word.text_uthmani_tajweed,
          text_imlaei: word.text_imlaei,
          text_indopak: word.text_indopak,
          code_v2: g.text,
          v2_page: g.page_number,
          verse_key: word.verse_key,
          location: word.location,
          line_number: p.line_number,
          page_number: p.page_number,
          text: p.text,
          translation: { text: m?.text ?? null, language_name: m?.language_name ?? 'english' },
          transliteration: { text: s?.text ?? null, language_name: s?.language_name ?? 'english' },
        };
        const list = wordsOf.get(id);
        if (list) list.push(built);
        else wordsOf.set(id, [built]);
      }
      for (const verse of core.verse ?? []) {
        const id = verse.id as number;
        if (id < from || id > to) continue;
        const words = wordsOf
          .get(id)
          ?.sort((a, b) => (a.position as number) - (b.position as number));
        if (!words || words.length !== printed.get(id)) throw new IncompleteCopy();
        // An ayah that runs over two pages counts for the page it ends on, as in the live answers.
        const row: Row = { ...verse, page_number: words.at(-1)!.page_number, words };
        if (q.mushaf === 7) row.juz_number = indopakJuz(id) ?? verse.juz_number;
        if (q.translations.length > 0) {
          row.translations = translated.map((rows, i) => {
            const t = rows.get(id);
            if (!t) throw new IncompleteCopy();
            return {
              id: t.id,
              resource_id: t.resource_id,
              text: t.text,
              resource_name: TRANSLATION_NAMES[q.translations[i]!],
              language_name: t.language_name,
            };
          });
        }
        out.push(row);
      }
    }
    if (out.length !== to - from + 1) throw new IncompleteCopy();
    return out.sort((a, b) => (a.id as number) - (b.id as number));
  }
}
