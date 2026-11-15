import type { ChatMessage } from '../llm/chat.js';

/** Bump when the prompt changes: stored notes are kept per version, so new ones are generated. */
export const PROMPT_VERSION = 4;
const MIN_CHARS = 40;
const MAX_CHARS = 900;

/** Everything the model is told about a word: reference data only, nothing about the user. */
export interface WordFacts {
  lemma: string;
  /** The root's letters, unspaced; null for a word with no root. */
  root: string | null;
  formLabel: string;
  pos: string | null;
  meanings: string[];
  rootMeanings: string[];
  /** How often this word (lemma) appears in the Quran. */
  wordOccurrences: number;
  /** How often any word of its root appears in the Quran. */
  rootOccurrences: number;
  siblings: { lemma: string; meaning: string | null }[];
}

const SYSTEM = `You explain one Arabic word of the Quran to an English-speaking learner.
Use only the facts in the JSON you are given: the word (lemma), its root, its form, its meanings, the root's meanings, how often the word and its root appear, and its sibling words.
Do not add anything the facts do not say: no claims about where or with what a word appears, no guesses about why meanings are connected, no history of the word, nothing about what a word shows, reflects or emphasises.
Never describe God or His attributes.
Write 2 or 3 short sentences of plain English, under 300 characters in total: what the root is about, what this form means, and what one or two siblings mean. Stop as soon as that is said.
Write English only: no Arabic script at all, not even the word itself. Name a word by its transliteration if you must name one; the app shows the Arabic beside your note.
Never quote, paraphrase or translate any verse of the Quran. Never give tafsir, religious rulings, opinions or advice.
If the facts are not enough to say something, leave it out; if you are unsure, say so briefly instead of guessing.
Reply with the explanation only: no heading, no list, no markdown.`;

/** The system rules and the facts as JSON. */
export function buildMessages(facts: WordFacts): ChatMessage[] {
  return [
    { role: 'system', content: SYSTEM },
    { role: 'user', content: JSON.stringify(facts) },
  ];
}

/** Every run of Arabic: the Arabic script property plus every Arabic block (some signs lack the property). */
const ARABIC_WORD =
  /[\p{scx=Arabic}\u0600-\u06FF\u0750-\u077F\u0870-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u{10EC0}-\u{10EFF}\u{1EE00}-\u{1EEFF}]+/gu;

/** Zero-width and direction controls: they can join, split or reorder letters without showing. */
const HIDDEN_FORMATTING = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF\u061C]/u;

/** Punctuation and digits that may stand on their own: neither can quote a verse. */
const PUNCTUATION_OR_DIGITS = /^[\u060C\u061B\u061F\u06D4\u0660-\u0669\u06F0-\u06F9]+$/u;

/** Harakat, Quranic marks and tatweel removed; the alef forms made one, so spellings compare equal. */
export function stripArabicMarks(text: string): string {
  return text
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[\u0671\u0623\u0625\u0622]/g, 'ا');
}

/**
 * A spelling reduced for comparison: marks, punctuation and digits gone, the Allah ligature
 * spelled out, alef maqsura and Farsi yeh written as ya, keheh as kaf, ta marbuta as ha and a
 * lone hamza as alef, so a model's spelling of a given form still matches it.
 */
function normalise(word: string): string {
  return stripArabicMarks(word.normalize('NFC'))
    .replace(/\uFDF2/g, '\u0627\u0644\u0644\u0647')
    .replace(/[\u060C\u061B\u061F\u06D4\u0660-\u0669\u06F0-\u06F9]/g, '')
    .replace(/[\u0649\u06CC]/g, '\u064A')
    .replace(/\u06A9/g, '\u0643')
    .replace(/\u0629/g, '\u0647')
    .replace(/\u0621/g, '\u0627');
}

/**
 * The Arabic a note may contain: the given forms (also with "ال", and with any dagger alef written
 * as a full alef), the root and its letters.
 */
function allowedArabic(facts: WordFacts): Set<string> {
  const forms = [facts.lemma, ...facts.siblings.map((s) => s.lemma)].flatMap((f) => [
    normalise(f),
    normalise(f.replace(/\u0670/g, '\u0627')),
    normalise(f.replace(/\u0648\u0670/g, '\u0627')),
    normalise(f.replace(/\u0649\u0670/g, '\u0627')),
  ]);
  const allowed = new Set<string>();
  for (const f of forms) {
    allowed.add(f);
    allowed.add(`\u0627\u0644${f}`);
  }
  if (facts.root) {
    const root = normalise(facts.root.replace(/\s+/g, ''));
    allowed.add(root);
    for (const letter of root) allowed.add(letter);
  }
  return allowed;
}

export type CheckResult = { note: string } | { reason: string };

/** The trimmed note, or why it was refused: the wrong length, or Arabic it was not given. */
export function checkExplanation(text: string, facts: WordFacts): CheckResult {
  const note = text.trim();
  if (note.length < MIN_CHARS) return { reason: `too short (${note.length})` };
  if (note.length > MAX_CHARS) return { reason: `too long (${note.length})` };
  if (HIDDEN_FORMATTING.test(note)) return { reason: 'hidden formatting character' };
  const allowed = allowedArabic(facts);
  let previous: { word: string; end: number } | null = null;
  for (const match of note.matchAll(ARABIC_WORD)) {
    const word = match[0];
    const bare = normalise(word);
    if (!bare && !PUNCTUATION_OR_DIGITS.test(word)) return { reason: `Arabic not given: ${word}` };
    if (bare && !allowed.has(bare)) return { reason: `Arabic not given: ${word}` };
    // Two Arabic words with only spaces between them could be a quoted phrase; single root letters
    // ("ر ح م") are the one exception.
    if (bare.length > 1) {
      if (previous && /^\s+$/u.test(note.slice(previous.end, match.index))) {
        return { reason: `Arabic words in a row: ${previous.word} ${word}` };
      }
      previous = { word, end: match.index + word.length };
    } else {
      previous = null;
    }
  }
  return { note };
}
