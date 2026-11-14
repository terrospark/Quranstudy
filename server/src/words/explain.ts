import type { ChatMessage } from '../llm/openRouterClient.js';

/** Bump when the prompt changes: stored notes are kept per version, so new ones are generated. */
export const PROMPT_VERSION = 1;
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
  /** How often the root appears in the Quran. */
  occurrences: number;
  siblings: { lemma: string; meaning: string | null }[];
}

const SYSTEM = `You explain one Arabic word of the Quran to an English-speaking learner.
Use only the facts in the JSON you are given: the word (lemma), its root, its form, its meanings, the root's meanings and its sibling words.
Write 3 to 5 short sentences of plain English: what the root is about, what this form means, and how one or two siblings relate to it.
Write Arabic only as the exact forms given in the JSON; otherwise use English or a simple transliteration.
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

const ARABIC_WORD = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]+/g;

/** Harakat, Quranic marks and tatweel removed; the alef forms made one, so spellings compare equal. */
export function stripArabicMarks(text: string): string {
  return text
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[\u0671\u0623\u0625\u0622]/g, 'ا');
}

/** The Arabic a note may contain: the given forms (also with "ال"), the root and its letters. */
function allowedArabic(facts: WordFacts): Set<string> {
  const forms = [facts.lemma, ...facts.siblings.map((s) => s.lemma)].map(stripArabicMarks);
  const allowed = new Set<string>();
  for (const f of forms) {
    allowed.add(f);
    allowed.add(`ال${f}`);
  }
  if (facts.root) {
    const root = stripArabicMarks(facts.root.replace(/\s+/g, ''));
    allowed.add(root);
    for (const letter of root) allowed.add(letter);
  }
  return allowed;
}

/** The trimmed note, or null when it is the wrong length or holds Arabic it was not given. */
export function checkExplanation(text: string, facts: WordFacts): string | null {
  const note = text.trim();
  if (note.length < MIN_CHARS || note.length > MAX_CHARS) return null;
  const allowed = allowedArabic(facts);
  for (const word of note.match(ARABIC_WORD) ?? []) {
    const bare = stripArabicMarks(word).replace(/[\u060C\u061B\u061F\u06D4]/g, '');
    if (bare && !allowed.has(bare)) return null;
  }
  return note;
}
