import { parseWordGrammar } from '../roots/grammar.js';
import type { CorpusSegment } from '../roots/corpus.js';

export interface PlaygroundWordRow {
  location: string;
  arabic: string;
  root: string | null;
  lemma: string | null;
  gloss: string | null;
  segments: unknown;
}

export interface PlaygroundQuestion {
  id: string;
  location: string;
  arabic: string;
  prompt: string;
  options: string[];
  answer: number;
  explanation: string;
}

const CASE_LABEL: Record<'nominative' | 'accusative' | 'genitive', string> = {
  nominative: 'Rafʿ (Nominative)',
  accusative: 'Naṣb (Accusative)',
  genitive: 'Jarr (Genitive)',
};

const ALL_CASES = ['Rafʿ (Nominative)', 'Naṣb (Accusative)', 'Jarr (Genitive)'] as const;

const FALLBACK_ROOTS = ['ع ل م', 'ر ح م', 'ك ت ب', 'ق و ل', 'ه د ي'];
const spacedRoot = (r: string) => Array.from(r.replace(/\s+/g, '')).join(' ');

function segmentsOf(raw: unknown): CorpusSegment[] {
  return Array.isArray(raw) ? (raw as CorpusSegment[]) : [];
}

/** Deterministic FNV-1a seeded Fisher–Yates shuffle so options are balanced yet reproducible. */
function shuffleDeterministic(items: readonly string[], seed: string): string[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    const j = (h >>> 0) % (i + 1);
    const tmp = out[i]!;
    out[i] = out[j]!;
    out[j] = tmp;
  }
  return out;
}

/**
 * Generates up to 6 corpus-derived grammar & root questions for any Surah:Ayah.
 * 100% derived from quran_words/parseWordGrammar; never fabricated.
 */
export function buildPlaygroundQuestions(
  rows: PlaygroundWordRow[],
  chapter: number,
  verse: number,
): PlaygroundQuestion[] {
  const questions: PlaygroundQuestion[] = [];
  const verseRoots = [
    ...new Set(rows.map((r) => (r.root ? spacedRoot(r.root) : null)).filter(Boolean)),
  ] as string[];

  for (const row of rows) {
    if (questions.length >= 6) break;
    const g = parseWordGrammar(segmentsOf(row.segments));

    if (g.case && questions.length < 6) {
      const right = CASE_LABEL[g.case];
      const options = shuffleDeterministic(ALL_CASES, `${row.location}:case`);
      questions.push({
        id: `pg:${row.location}:case`,
        location: row.location,
        arabic: row.arabic,
        prompt: `What is the Nahw case of ${row.arabic}?`,
        options,
        answer: options.indexOf(right),
        explanation: `${row.arabic} (${row.gloss ?? g.pos}) is in the ${right} case in ${chapter}:${verse}.`,
      });
    }

    if (row.root && questions.length < 6) {
      const right = spacedRoot(row.root);
      const distractors = [...verseRoots, ...FALLBACK_ROOTS].filter((r) => r !== right);
      const rawOptions = [right, ...distractors.slice(0, 2)];
      if (rawOptions.length === 3) {
        const options = shuffleDeterministic(rawOptions, `${row.location}:root`);
        questions.push({
          id: `pg:${row.location}:root`,
          location: row.location,
          arabic: row.arabic,
          prompt: `What is the 3-letter root of ${row.arabic}?`,
          options,
          answer: options.indexOf(right),
          explanation: `${row.arabic} comes from the root ${right}${row.gloss ? ` (${row.gloss})` : ''}.`,
        });
      }
    }

    if (g.pos && questions.length < 6) {
      const posTitle = g.pos.charAt(0).toUpperCase() + g.pos.slice(1);
      const pool = ['Noun', 'Verb', 'Preposition', 'Particle', 'Pronoun'].filter(
        (p) => p !== posTitle,
      );
      const options = shuffleDeterministic([posTitle, pool[0]!, pool[1]!], `${row.location}:pos`);
      questions.push({
        id: `pg:${row.location}:pos`,
        location: row.location,
        arabic: row.arabic,
        prompt: `What part of speech is ${row.arabic}?`,
        options,
        answer: options.indexOf(posTitle),
        explanation: `${row.arabic} functions as a ${posTitle.toLowerCase()} in ${chapter}:${verse}.`,
      });
    }
  }

  return questions.slice(0, 6);
}
