import type { Db } from '../db/db.js';
import { bwToArabic, type CorpusSegment } from '../roots/corpus.js';
import { parseWordGrammar, type WordGrammar } from '../roots/grammar.js';
import type { GrammarItem } from './bank.js';

export type CorpusWordRow = {
  /** 'chapter:verse:position' */
  location: string;
  chapter: number;
  verse: number;
  segments: CorpusSegment[];
};

/** Items per topic; the first ones by location, so the set never changes between runs. */
const MAX_PER_TOPIC = 40;

const BLANK = '____';

/** Arabic short vowels and tanwin, by case. The Quran items cover chapter 1 and 78-114 only. */
const CASE_ENDINGS = {
  nominative: { short: 'ُ', tanwin: 'ٌ' },
  accusative: { short: 'َ', tanwin: 'ً' },
  genitive: { short: 'ِ', tanwin: 'ٍ' },
} as const;
type Case = keyof typeof CASE_ENDINGS;
const CASE_ORDER: Case[] = ['nominative', 'accusative', 'genitive'];

const CASE_FACTS: Record<Case, { name: string; vowel: string; tanwinVowel: string }> = {
  nominative: { name: "marfū' (nominative)", vowel: 'damma', tanwinVowel: 'damma' },
  accusative: { name: 'mansūb (accusative)', vowel: 'fatha', tanwinVowel: 'fatha' },
  genitive: { name: 'majrūr (genitive)', vowel: 'kasra', tanwinVowel: 'kasra' },
};

const PARTICLE_TAGS = new Set([
  'P',
  'ACC',
  'CONJ',
  'NEG',
  'INTG',
  'COND',
  'FUT',
  'CERT',
  'SUB',
  'PREV',
  'RES',
  'RET',
  'AMD',
  'ANS',
  'AVR',
  'EXH',
  'EXP',
  'IMPN',
  'INC',
  'SUP',
  'SUR',
]);

const inQuranRange = (chapter: number) => chapter === 1 || (chapter >= 78 && chapter <= 114);

/** Corpus forms carry stray punctuation (e.g. "hu,"); keep only Arabic letters and marks. */
const arabicOf = (bw: string) => bwToArabic(bw.replace(/^\+|\+$/g, '')).replace(/[^؀-ۿ]/g, '');

const wordOf = (segments: CorpusSegment[]) => segments.map((s) => arabicOf(s.form)).join('');

function rawPos(segments: CorpusSegment[]): string {
  const stem = segments.find((s) => s.features.includes('STEM')) ?? segments[0];
  return stem?.features.find((f) => f.startsWith('POS:'))?.slice(4) ?? stem?.tag ?? '';
}

type Draft = GrammarItem extends infer T
  ? T extends GrammarItem
    ? Omit<T, 'id' | 'topic' | 'source'>
    : never
  : never;

/** A multiple_choice draft; `answer` is the index of the correct option. */
function choice(
  prompt: string,
  arabic: string,
  options: string[],
  answer: number,
  explanation: string,
): Draft {
  return { type: 'multiple_choice', prompt, arabic, options, answer, explanation };
}

function wordTypeItem(pos: string, arabic: string): Draft | null {
  const options = ['Noun', 'Verb', 'Particle'];
  const prompt = 'Is this word a noun, a verb or a particle?';
  if (pos === 'N')
    return choice(prompt, arabic, options, 0, 'It names something, so it is a noun (ism).');
  if (pos === 'V')
    return choice(prompt, arabic, options, 1, "It tells an action, so it is a verb (fi'l).");
  if (PARTICLE_TAGS.has(pos))
    return choice(
      prompt,
      arabic,
      options,
      2,
      'It is a small word that needs other words, so it is a particle (harf).',
    );
  return null;
}

function definiteItem(g: WordGrammar, arabic: string): Draft | null {
  const options = ['Definite', 'Indefinite'];
  const prompt = 'Is this noun definite or indefinite?';
  if (g.state === 'definite')
    return choice(prompt, arabic, options, 0, "It has al (ٱلْ), so it is definite (ma'rifa).");
  if (g.state === 'indefinite')
    return choice(prompt, arabic, options, 1, 'It has no al (ٱلْ), so it is indefinite (nakira).');
  return null;
}

function genderItem(g: WordGrammar, arabic: string): Draft | null {
  if (!g.gender) return null;
  const options = ['Masculine', 'Feminine'];
  const prompt = 'Is this noun masculine or feminine?';
  const taa = arabic.includes('ة');
  if (g.gender === 'masculine')
    return choice(prompt, arabic, options, 0, 'This noun is masculine (mudhakkar).');
  return choice(
    prompt,
    arabic,
    options,
    1,
    taa
      ? "It ends with taa marbuta, so it is feminine (mu'annath)."
      : "This noun is feminine (mu'annath).",
  );
}

function numberItem(g: WordGrammar, arabic: string): Draft | null {
  if (!g.number) return null;
  const options = ['Singular', 'Dual', 'Plural'];
  const prompt = 'Is this noun singular, dual or plural?';
  if (g.number === 'singular')
    return choice(prompt, arabic, options, 0, 'It means one, so it is singular (mufrad).');
  if (g.number === 'dual')
    return choice(prompt, arabic, options, 1, 'It means two, so it is dual (muthanna).');
  return choice(prompt, arabic, options, 2, "It means three or more, so it is plural (jam').");
}

function tenseItem(g: WordGrammar, arabic: string): Draft | null {
  if (!g.aspect) return null;
  const options = ['Past', 'Present', 'Command'];
  const prompt = 'Is this verb past, present or a command?';
  if (g.aspect === 'perfect')
    return choice(
      prompt,
      arabic,
      options,
      0,
      'It is a finished action, so it is a past verb (al-māḍī).',
    );
  if (g.aspect === 'imperfect')
    return choice(
      prompt,
      arabic,
      options,
      1,
      "It is an action happening now or often, so it is a present verb (al-muḍāri').",
    );
  return choice(
    prompt,
    arabic,
    options,
    2,
    'It tells someone to act, so it is a command verb (al-amr).',
  );
}

/**
 * The case ending a learner can see: the last character of the stem is a short vowel or
 * tanwin. The ending must also agree with the word's case (a sound plural in the genitive
 * ends in a fatha, so it is skipped), or the explanation would teach the wrong rule.
 */
function caseItem(segments: CorpusSegment[], g: WordGrammar): Draft | null {
  if (!g.case) return null;
  const stemIndex = Math.max(
    segments.findIndex((s) => s.features.includes('STEM')),
    0,
  );
  const stem = arabicOf(segments[stemIndex]?.form ?? '');
  const ending = stem.slice(-1);
  const tanwin = Object.values(CASE_ENDINGS).some((e) => e.tanwin === ending);
  const own = CASE_ENDINGS[g.case];
  if (ending !== (tanwin ? own.tanwin : own.short)) return null;

  const before = segments
    .slice(0, stemIndex)
    .map((s) => arabicOf(s.form))
    .join('');
  const after = segments
    .slice(stemIndex + 1)
    .map((s) => arabicOf(s.form))
    .join('');
  const stemBody = stem.slice(0, -1);
  const withEnding = (e: string) => `${before}${stemBody}${e}${after}`;
  const kind = tanwin ? 'tanwin' : 'short';
  const options = CASE_ORDER.map((c) => withEnding(CASE_ENDINGS[c][kind]));
  const facts = CASE_FACTS[g.case];
  const vowel = tanwin ? facts.tanwinVowel : facts.vowel;
  return {
    type: 'choose_ending',
    prompt: `This noun is ${facts.name}. Choose the right ending.`,
    arabic: `${before}${stemBody}${BLANK}${after}`,
    options,
    answer: CASE_ORDER.indexOf(g.case),
    explanation: tanwin
      ? `It ends in a tanwin ${vowel}, so it is ${facts.name}.`
      : `It ends in a ${vowel}, so it is ${facts.name}.`,
  };
}

const TOPIC_ORDER = [
  'word-types',
  'definite-indefinite',
  'gender',
  'number',
  'cases',
  'verb-tenses',
] as const;

function draftsFor(segments: CorpusSegment[]): [string, Draft | null][] {
  const pos = rawPos(segments);
  const g = parseWordGrammar(segments);
  const arabic = wordOf(segments);
  if (!arabic) return [];
  const isNoun = pos === 'N';
  return [
    // A word with a prefix (وَٱلْعَصْرِ, بِسْمِ) is several words in one; its type is ambiguous for a child.
    [
      'word-types',
      segments.some((s) => s.features.includes('PREFIX')) ? null : wordTypeItem(pos, arabic),
    ],
    ['definite-indefinite', isNoun ? definiteItem(g, arabic) : null],
    ['gender', isNoun ? genderItem(g, arabic) : null],
    ['number', isNoun ? numberItem(g, arabic) : null],
    ['cases', isNoun ? caseItem(segments, g) : null],
    ['verb-tenses', pos === 'V' ? tenseItem(g, arabic) : null],
  ];
}

const byLocation = (a: CorpusWordRow, b: CorpusWordRow) => {
  const [pa, pb] = [a.location, b.location].map((l) => Number(l.split(':')[2] ?? 0));
  return (
    a.chapter - b.chapter || a.verse - b.verse || pa! - pb! || (a.location < b.location ? -1 : 1)
  );
};

/**
 * Builds Grammar Items from Quran corpus words (chapter 1 and 78-114 only). One item per
 * (topic, word), ids `q.<topic>.<chapter>:<verse>:<position>`, at most 40 per topic taken in
 * Quran order. A word is skipped for a topic whenever the feature it needs is missing.
 */
export function generateCorpusItems(words: CorpusWordRow[]): GrammarItem[] {
  const byTopic = new Map<string, GrammarItem[]>(TOPIC_ORDER.map((t) => [t, []]));
  const sorted = words.filter((w) => inQuranRange(w.chapter)).sort(byLocation);
  for (const w of sorted) {
    for (const [topic, draft] of draftsFor(w.segments)) {
      const list = byTopic.get(topic)!;
      if (!draft || list.length >= MAX_PER_TOPIC) continue;
      list.push({
        ...draft,
        id: `q.${topic}.${w.location}`,
        topic,
        source: { kind: 'quran', chapter: w.chapter, verse: w.verse },
      } as GrammarItem);
    }
  }
  return TOPIC_ORDER.flatMap((t) => byTopic.get(t)!);
}

function segmentsOf(value: unknown): CorpusSegment[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (s): s is CorpusSegment =>
      typeof s === 'object' &&
      s !== null &&
      typeof s.form === 'string' &&
      typeof s.tag === 'string' &&
      Array.isArray(s.features) &&
      s.features.every((f: unknown) => typeof f === 'string'),
  );
}

/** The slice of a Fastify logger the corpus source needs. */
export type WarnLogger = { warn(obj: object, msg: string): void };

/**
 * Generates the corpus items from `quran_words` the first time they are asked for and keeps
 * a non-empty result. If the query fails (for example before the corpus is imported) the
 * error is logged and the answer is `[]`; an empty result is not kept either, so the next
 * call tries again once the corpus has been imported.
 */
export function createCorpusItemSource(
  db: Db,
  log?: WarnLogger,
): { get(): Promise<GrammarItem[]> } {
  let cached: Promise<GrammarItem[]> | undefined;
  const load = async (): Promise<GrammarItem[]> => {
    const rows = await db.asService(async (q) => {
      const res = await q.query(
        `select location, chapter, verse, segments from quran_words
          where chapter = 1 or chapter between 78 and 114
          order by chapter, verse, position`,
      );
      return res.rows as { location: string; chapter: number; verse: number; segments: unknown }[];
    });
    return generateCorpusItems(rows.map((r) => ({ ...r, segments: segmentsOf(r.segments) })));
  };
  return {
    get() {
      if (cached) return cached;
      const attempt = load()
        .catch((err: unknown) => {
          log?.warn({ err }, 'grammar corpus items could not be generated');
          return [] as GrammarItem[];
        })
        .then((items) => {
          if (items.length === 0 && cached === attempt) cached = undefined;
          return items;
        });
      cached = attempt;
      return attempt;
    },
  };
}
