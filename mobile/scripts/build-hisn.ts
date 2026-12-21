// Builds src/features/adhkar/hisn.generated.ts from a hisnmuslim.com snapshot (never committed),
// the Quran mapping (scripts/hisn/quran-map.json) and the count overrides (ADR 0023).
//
// Run from mobile/:
//   npm run gen:hisn -- <snapshotDir> [--verify-quran <apiBase>] [--report-counts] [--preview-corrections]
//
// The snapshot holds the English index (husn_en.json or idx.json), the Arabic index (husn_ar.json)
// and one <chapterId>.json per chapter. --verify-quran checks every quran part against the QF words
// served by the Jariya API; the words are compared in memory only and never written anywhere.
// Fixes to the source text live in scripts/hisn/corrections.json and apply once a reviewer approves
// them; --preview-corrections applies the unapproved ones too, for a look (never commit that output).
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { AdhkarSlot, HisnChapter, HisnCount, HisnItem, HisnPart, HisnSourceRef } from '../src/features/adhkar/types';
import {
  arabicCountHints,
  attachFloatingMarks,
  cleanText,
  countHints,
  dropUnmatchedBrackets,
  fixEnglish,
  fixTranslit,
  holdsBasmala,
  parseHisnFile,
  quranSpans,
  spellingFold,
  splitBracketedNote,
  stripWrappingParens,
  stripWrappingQuotes,
  tidyTitle,
} from './hisn/transform';
import { applyCorrections, checkCorrections, correctParts, type Correction } from './hisn/corrections';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(here, '../src/features/adhkar/hisn.generated.ts');
const readJson = <T>(name: string) => JSON.parse(readFileSync(resolve(here, 'hisn', name), 'utf8')) as T;

type Override = { item: number; count: HisnCount; countBySlot?: Partial<Record<AdhkarSlot, HisnCount>>; because: string };
type Reviewed = { item: number; why: string };
type TextPart = Extract<HisnPart, { kind: 'text' }>;
type QuranPart = Extract<HisnPart, { kind: 'quran' }>;
type ReadPart = Extract<HisnPart, { kind: 'read' }>;

/** An item the book ties to certain times, with the Arabic words that say so (item-slots.json). */
type Slotted = { item: number; slots: AdhkarSlot[]; because: string };
/** An item whose source transliteration is wrong and is not shown (translit-dropped.json). */
type Dropped = { item: number; startsWith: string; why: string };
const ALL_SLOTS: AdhkarSlot[] = ['morning', 'evening', 'fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

const errors: string[] = [];
const fail = (msg: string) => errors.push(msg);

// ---- arguments ----
const args = process.argv.slice(2);
const flag = (name: string) => args.indexOf(name);
const snapshotDir = args[0] && !args[0].startsWith('--') ? resolve(args[0]) : null;
const verifyAt = flag('--verify-quran');
const apiBase = verifyAt === -1 ? null : args[verifyAt + 1];
const reportCounts = flag('--report-counts') !== -1;
const previewCorrections = flag('--preview-corrections') !== -1;
if (!snapshotDir || (verifyAt !== -1 && !apiBase)) {
  console.error('usage: build-hisn.ts <snapshotDir> [--verify-quran <apiBase>] [--report-counts] [--preview-corrections]');
  process.exit(1);
}

// ---- read the snapshot ----
type SourceIndex = { ID: number; TITLE: string; AUDIO_URL: string };
type SourceItem = {
  ID: number;
  ARABIC_TEXT?: string;
  Text?: string; // chapter 132's one item names its Arabic field `Text`
  LANGUAGE_ARABIC_TRANSLATED_TEXT?: string;
  TRANSLATED_TEXT?: string;
  REPEAT: number;
};
/** One source item with every field cleaned. */
type Source = { chapter: number; position: number; id: number; ar: string; en: string; translit: string; repeat: number };

// ---- corrections (applied as each field is read, so every later check sees the corrected text) ----
const correctionFile = readJson<{ corrections: unknown }>('corrections.json');
const shapeErrors = checkCorrections(correctionFile.corrections);
shapeErrors.forEach(fail);
const corrections = shapeErrors.length ? [] : (correctionFile.corrections as Correction[]);
const applies = (c: Correction) => c.approved || previewCorrections;
const forItem = (id: number, field?: string) => corrections.filter((c) => c.item === id && (!field || c.field === field));
const forTitle = (chapter: number, field: string) =>
  corrections.filter((c) => c.item === undefined && c.chapter === chapter && c.field === field);
const correct = (text: string, list: readonly Correction[]) => {
  const r = applyCorrections(text, list, applies);
  r.errors.forEach(fail);
  return r.text;
};

const readSnapshot = (name: string) => readFileSync(join(snapshotDir, name), 'utf8');
const enIndexName = ['husn_en.json', 'idx.json'].find((n) => existsSync(join(snapshotDir, n)));
if (!enIndexName || !existsSync(join(snapshotDir, 'husn_ar.json'))) {
  console.error('snapshot needs the English index (husn_en.json or idx.json) and husn_ar.json');
  process.exit(1);
}
const enIndex = parseHisnFile(readSnapshot(enIndexName)) as SourceIndex[];
const arTitles = new Map((parseHisnFile(readSnapshot('husn_ar.json')) as SourceIndex[]).map((c) => [c.ID, cleanText(c.TITLE)]));

/**
 * The index's audio URLs of chapters 91 and 92 are off by one (both 91 and 90 end `_091`, and `_093`
 * is missing); every other chapter is `_<id + 1>`, so these two take the numbers the gap leaves.
 */
const BOOK_NUMBER_FIXES: Record<number, { audio: number; book: number }> = {
  91: { audio: 91, book: 92 },
  92: { audio: 92, book: 93 },
};

const bookNumber = (chapterId: number, audioUrl: string) => {
  const m = /_(\d{3})\.mp3$/.exec(audioUrl);
  if (!m) throw new Error(`no book number in ${audioUrl}`);
  const fix = BOOK_NUMBER_FIXES[chapterId];
  if (!fix) return Number(m[1]);
  if (fix.audio !== Number(m[1])) throw new Error(`chapter ${chapterId}'s audio is now ${audioUrl}: recheck BOOK_NUMBER_FIXES`);
  return fix.book;
};

const sources = new Map<number, Source>();
const chapterSources = enIndex
  .map((c) => {
    const raw = parseHisnFile(readSnapshot(`${c.ID}.json`)) as SourceItem[];
    const items = raw.map((it, i): Source => {
      // Items 133 and 185 have no TRANSLATED_TEXT: their English sits in the transliteration field.
      const misplaced = it.TRANSLATED_TEXT === undefined;
      const s: Source = {
        chapter: c.ID,
        position: i + 1,
        id: it.ID,
        ar: correct(cleanText(it.ARABIC_TEXT ?? it.Text ?? ''), forItem(it.ID, 'ar')),
        en: correct(cleanText((misplaced ? it.LANGUAGE_ARABIC_TRANSLATED_TEXT : it.TRANSLATED_TEXT) ?? ''), forItem(it.ID, 'en')),
        translit: correct(misplaced ? '' : cleanText(it.LANGUAGE_ARABIC_TRANSLATED_TEXT ?? ''), forItem(it.ID, 'translit')),
        repeat: it.REPEAT,
      };
      if (sources.has(s.id)) fail(`item ${s.id} appears twice`);
      sources.set(s.id, s);
      return s;
    });
    const titleAr = arTitles.get(c.ID);
    if (!titleAr) fail(`chapter ${c.ID} has no Arabic title`);
    return {
      id: c.ID,
      book: bookNumber(c.ID, c.AUDIO_URL),
      titleAr: attachFloatingMarks(tidyTitle(correct(titleAr ?? '', forTitle(c.ID, 'titleAr')))),
      titleEn: fixEnglish(correct(cleanText(c.TITLE), forTitle(c.ID, 'titleEn'))),
      items,
    };
  })
  .sort((a, b) => a.book - b.book);
for (const c of corrections) {
  if (c.item === undefined ? !chapterSources.some((ch) => ch.id === c.chapter) : sources.get(c.item)?.chapter !== c.chapter)
    fail(`corrections.json: ${c.item === undefined ? `chapter ${c.chapter}` : `item ${c.item} of chapter ${c.chapter}`} does not exist`);
  // Quran wording inside ﴿…﴾ is never corrected here: it is shown from QF (quran-map.json), as QF has it.
  const src = c.item !== undefined && c.field === 'ar' ? sources.get(c.item) : undefined;
  if (src && quranSpans(src.ar).some((span) => span.includes(applies(c) ? c.new : c.old)))
    fail(`corrections.json: item ${c.item} corrects text inside ﴿…﴾, which is Quran and is never corrected: ${c.old}`);
}
chapterSources.forEach((c, i) => {
  if (i > 0 && c.book === chapterSources[i - 1]!.book) fail(`chapters ${chapterSources[i - 1]!.id} and ${c.id} share book number ${c.book}`);
});

// ---- the hand-checked files ----
const quranMap = readJson<Record<string, HisnPart[]>>('quran-map.json');
const overrides = readJson<Override[]>('count-overrides.json');
const reviewed = readJson<Reviewed[]>('count-reviewed.json');
const slotted = readJson<Slotted[]>('item-slots.json');
const dropped = readJson<Dropped[]>('translit-dropped.json');
/** Where the book took each item from, in English and Arabic (ADR 0025). */
const references = readJson<{ items: Record<string, { en: string | null; ar: string | null }> }>('references.json').items;
const slotsById = new Map(slotted.map((s) => [s.item, s.slots]));
const droppedIds = new Set(dropped.map((d) => d.item));
const overrideById = new Map(overrides.map((o) => [o.item, o]));
const reviewedIds = new Set(reviewed.map((r) => r.item));
const mappedById = new Map<number, HisnPart[]>();

for (const [key, mapParts] of Object.entries(quranMap)) {
  const [chapter, id] = key.split(':').map(Number);
  const src = sources.get(id!);
  if (!src || src.chapter !== chapter) {
    fail(`quran-map key ${key} is not an item of that chapter`);
    continue;
  }
  // The map holds raw slices of the source: carry the item's corrections into them too.
  const fixed = correctParts(mapParts.filter((p): p is TextPart => p.kind === 'text'), forItem(id!), applies);
  fixed.errors.forEach(fail);
  let nextText = 0;
  const parts = mapParts.map((p) => (p.kind === 'text' ? fixed.parts[nextText++]! : p));
  for (const p of parts) {
    if (p.kind !== 'text') continue;
    if (!src.ar.includes(p.ar)) fail(`${key}: text part ar is not in the source: ${p.ar}`);
    if (!src.en.includes(p.en)) fail(`${key}: text part en is not in the source: ${p.en}`);
    if (p.translit !== null && !src.translit.includes(p.translit))
      fail(`${key}: text part translit is not in the source: ${p.translit}`);
  }
  mappedById.set(id!, parts);
}
for (const o of [...overrides, ...reviewed]) if (!sources.has(o.item)) fail(`count file names unknown item ${o.item}`);
for (const o of overrides) {
  const src = sources.get(o.item);
  if (src && !src.en.includes(o.because) && !src.ar.includes(o.because))
    fail(`override for ${o.item}: "because" is not in the item's source text: ${o.because}`);
}

for (const s of slotted) {
  const src = sources.get(s.item);
  if (!src) fail(`item-slots.json names unknown item ${s.item}`);
  else if (!src.ar.includes(s.because)) fail(`slots for ${s.item}: "because" is not in the item's Arabic: ${s.because}`);
  if (!s.slots.length || s.slots.some((x) => !ALL_SLOTS.includes(x))) fail(`slots for ${s.item}: unknown slot in ${s.slots.join(',')}`);
}
for (const d of dropped) {
  const src = sources.get(d.item);
  if (!src) fail(`translit-dropped.json names unknown item ${d.item}`);
  // If the source is ever corrected, the dropped transliteration must be looked at again.
  else if (!src.translit.startsWith(d.startsWith)) fail(`translit of ${d.item} no longer starts "${d.startsWith}": recheck translit-dropped.json`);
  if (mappedById.has(d.item)) fail(`translit-dropped.json: ${d.item} is a mapped item; drop its transliteration in quran-map.json`);
}

// ---- build ----
/** The book's outer (( )) quotation marks, then the ( ) it prints round most adhkar or a ( )( ) pair. */
const unwrap = (s: string) => splitBracketedNote(stripWrappingParens(stripWrappingQuotes(s)));

const textPart = (s: Source): TextPart => ({
  kind: 'text',
  ar: unwrap(s.ar),
  en: fixEnglish(unwrap(s.en)),
  translit: droppedIds.has(s.id) ? null : fixTranslit(unwrap(s.translit)),
});

/**
 * A mapped item's text part as stored in quran-map.json (a raw slice of the source), with the bracket
 * the cut left unpartnered dropped (a cut through a quotation would otherwise show a stray "((" or
 * "))") and ʿayn written.
 */
const cutTextPart = (p: TextPart): TextPart => ({
  kind: 'text',
  ar: dropUnmatchedBrackets(p.ar),
  en: fixEnglish(dropUnmatchedBrackets(p.en)),
  translit: fixTranslit(p.translit === null ? null : dropUnmatchedBrackets(p.translit)),
});

/** An item's reference, or undefined when references.json has neither language for it. */
function referenceOf(id: number): HisnSourceRef | undefined {
  const r = references[String(id)];
  if (!r || (!r.en && !r.ar)) return undefined;
  return { ...(r.en && { en: r.en }), ...(r.ar && { ar: r.ar }) };
}

const chapters: HisnChapter[] = chapterSources.map((c) => ({
  id: c.id,
  book: c.book,
  titleAr: c.titleAr,
  titleEn: c.titleEn,
  items: c.items.map((s): HisnItem => {
    const mapped = mappedById.get(s.id);
    const parts = mapped
      ? mapped.map((p) => (p.kind === 'text' ? cutTextPart(p) : p))
      : [textPart(s)];
    const o = overrideById.get(s.id);
    const slots = slotsById.get(s.id);
    return {
      id: s.id,
      count: o ? o.count : s.repeat,
      ...(o?.countBySlot && { countBySlot: o.countBySlot }),
      ...(slots && { slots }),
      parts,
      ...(referenceOf(s.id) && { source: referenceOf(s.id) }),
    };
  }),
}));

// ---- checks ----
for (const key of Object.keys(references))
  if (!sources.has(Number(key))) fail(`references.json names unknown item ${key}`);
for (const id of sources.keys()) {
  const r = references[String(id)];
  if (!r?.en || !r.ar) fail(`item ${id} has no ${!r?.en ? 'English' : 'Arabic'} reference in references.json`);
  // A reference names books and pages; Quran wording never belongs in it (ADR 0023).
  else if (/[﴿﴾]/.test(r.en + r.ar) || holdsBasmala(r.ar)) fail(`reference of ${id} quotes the Quran`);
}
for (const c of chapters)
  c.items.forEach((it, i) => {
    const where = `${c.id}:${i + 1} (id ${it.id})`;
    it.parts.forEach((p, j) => {
      if (p.kind === 'text' && /[﴿﴾]/.test(p.ar + p.en + (p.translit ?? '')))
        fail(`${where} has ﴿…﴾ in a text part: map it in quran-map.json`);
      // The basmala is Quran wording: never typed text, always a basmala part (ADR 0023).
      if (p.kind === 'text' && holdsBasmala(p.ar))
        fail(`${where} has the basmala in a text part: write it as { "kind": "basmala" } in quran-map.json`);
      if (p.kind === 'basmala') {
        const next = it.parts[j + 1];
        if (next?.kind !== 'quran' || next.from !== 1 || next.fromWord !== undefined)
          fail(`${where}: a basmala part must come right before the first ayah of a surah`);
      }
    });
  });

/** Every count the item's English or Arabic states. */
const hintsOf = (s: Source) => [...countHints(s.en), ...arabicCountHints(s.ar)];
const mismatches = [...sources.values()].filter((s) => hintsOf(s).some((h) => h !== s.repeat));
if (reportCounts) {
  console.log('count hints (* = differs from REPEAT):');
  for (const c of chapterSources)
    for (const s of c.items) {
      const en = countHints(s.en);
      const ar = arabicCountHints(s.ar);
      if (!en.length && !ar.length) continue;
      const mark = [...en, ...ar].some((h) => h !== s.repeat) ? '*' : ' ';
      const done = overrideById.has(s.id) ? 'override' : reviewedIds.has(s.id) ? 'reviewed' : '';
      console.log(`${mark} ${c.id}:${s.position} id ${s.id} REPEAT ${s.repeat} en ${en.join(',')} ar ${ar.join(',')} ${done}\n    ${s.en}\n    ${s.ar}`);
    }
}
for (const s of mismatches)
  if (!overrideById.has(s.id) && !reviewedIds.has(s.id))
    fail(`${s.chapter}:${s.position} (id ${s.id}) states ${hintsOf(s).join(',')} but REPEAT is ${s.repeat}: add it to count-overrides.json or count-reviewed.json`);

// ---- Quran verification ----
type QfWord = { position: number; char_type_name: string; text_imlaei: string };
type QfVerse = { verse_key: string; words: QfWord[] };
const pages = new Map<string, Promise<QfVerse[]>>();
const PER_PAGE = 50;

async function verse(chapter: number, ayah: number): Promise<QfVerse> {
  const page = Math.ceil(ayah / PER_PAGE);
  const key = `${chapter}:${page}`;
  if (!pages.has(key)) {
    const url = `${apiBase!.replace(/\/$/, '')}/v1/content/chapters/${chapter}/verses?language=en&translations=20&page=${page}&per_page=${PER_PAGE}`;
    pages.set(
      key,
      fetch(url).then(async (r) => {
        if (!r.ok) throw new Error(`GET ${url} → ${r.status}`);
        return ((await r.json()) as { verses: QfVerse[] }).verses;
      }),
    );
  }
  const v = (await pages.get(key)!).find((x) => x.verse_key === `${chapter}:${ayah}`);
  if (!v) throw new Error(`QF has no ayah ${chapter}:${ayah}`);
  return v;
}

/** The QF words a quran part draws, folded for comparison. */
async function partText(p: QuranPart): Promise<string> {
  let s = '';
  for (let a = p.from; a <= p.to; a++) {
    for (const w of (await verse(p.chapter, a)).words) {
      if (w.char_type_name !== 'word') continue;
      if (a === p.from && p.fromWord !== undefined && w.position < p.fromWord) continue;
      if (a === p.to && p.toWord !== undefined && w.position > p.toWord) continue;
      s += w.text_imlaei;
    }
  }
  return spellingFold(s);
}

async function verifyQuran(): Promise<number> {
  let verified = 0;
  for (const [id, parts] of mappedById) {
    const src = sources.get(id)!;
    const spans = quranSpans(src.ar).map(spellingFold);
    const quran = parts.filter((p): p is QuranPart => p.kind === 'quran');
    const read = parts.filter((p): p is ReadPart => p.kind === 'read');
    // A read item's marked Quran is the opening ayah of each surah it names, in order.
    const expected = read.length
      ? await Promise.all(read.flatMap((r) => r.surahs.slice(0, spans.length)).map((c) => partText({ kind: 'quran', chapter: c, from: 1, to: 1 })))
      : await Promise.all(quran.map(partText));
    const where = `${src.chapter}:${src.position} (id ${id})`;
    if (expected.length !== spans.length) {
      fail(`${where}: ${spans.length} ﴿…﴾ spans but ${expected.length} quran parts`);
      continue;
    }
    let ok = true;
    spans.forEach((span, i) => {
      if (span !== expected[i]) {
        ok = false;
        fail(`${where} span ${i + 1} differs from QF\n  book: ${span}\n  QF:   ${expected[i]}`);
      }
    });
    if (ok) verified++;
  }
  return verified;
}

// ---- write ----
async function main() {
  let verified = 0;
  if (apiBase && !errors.length) verified = await verifyQuran();
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exit(1);
  }

  const files = readdirSync(snapshotDir!).filter((f) => f.endsWith('.json')).sort();
  const hash = createHash('sha256');
  for (const f of files) hash.update(readFileSync(join(snapshotDir!, f)));
  const fetched = /\d{4}-\d{2}-\d{2}/.exec(basename(snapshotDir!))?.[0] ?? new Date().toISOString().slice(0, 10);
  const source = { fetched, sha256: hash.digest('hex'), quranVerified: apiBase !== null };

  writeFileSync(
    OUT,
    `// Generated by mobile/scripts/build-hisn.ts — do not edit.\n` +
      `import type { HisnChapter } from './types';\n\n` +
      `export const HISN_SOURCE: { fetched: string; sha256: string; quranVerified: boolean } = ${JSON.stringify(source)};\n\n` +
      `export const HISN: readonly HisnChapter[] = ${JSON.stringify(chapters, null, 2)};\n`,
  );
  const items = chapters.reduce((n, c) => n + c.items.length, 0);
  const applied = corrections.filter(applies).length;
  console.log(
    `${chapters.length} chapters, ${items} items, ` +
      (apiBase ? `${verified} quran items verified` : 'quran not verified') +
      `, ${applied} of ${corrections.length} corrections applied` +
      (previewCorrections ? ' (PREVIEW: includes unapproved corrections, do not commit)' : ''),
  );
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
