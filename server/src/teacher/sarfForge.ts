/**
 * Sarf Forge (Root x Pattern Synthesizer & Word Dissector — ADR 0008).
 *
 * Strictly enforces the Zero-Synthesis Invariant:
 * - Only corpus-attested Quranic patterns (wazn) actually present in MAQAM/quran_words
 *   for a given 3-letter root are ever returned on the Pattern Dial.
 * - Never fabricates unattested Arabic verbs or synthetic forms.
 */
import type { MaqamClitic } from '../roots/maqam.js';

export interface AttestedRootWord {
  location: string;
  verseKey: string;
  arabic: string;
  lemma: string;
  wazn: string | null;
  verbForm: string | null;
  pos: string;
  formLabel: string;
  gloss: string | null;
  clitics: MaqamClitic[];
}

export interface SarfPatternSlot {
  wazn: string;
  verbForm: string | null;
  formLabel: string;
  lemma: string;
  occurrences: number;
  sampleArabic: string;
  sampleVerseKey: string;
  sampleLocation: string;
  sampleGloss: string | null;
}

export interface SarfForgePayload {
  root: string;
  radicals: string[];
  totalOccurrences: number;
  attestedPatterns: SarfPatternSlot[];
}

export interface WordMorphemeSlice {
  kind: 'proclitic' | 'stem' | 'enclitic';
  arabic: string;
  tag: string;
  slot?: string;
}

export interface WordDissectorPayload {
  location: string;
  verseKey: string;
  arabic: string;
  root: string | null;
  radicals: string[];
  lemma: string | null;
  wazn: string | null;
  verbForm: string | null;
  gloss: string | null;
  slices: WordMorphemeSlice[];
}

/**
 * Builds the Sarf Forge Pattern Dial for a root strictly from corpus-attested words.
 */
export function buildSarfForge(
  rootArabic: string,
  attestedWords: readonly AttestedRootWord[],
): SarfForgePayload {
  const bare = rootArabic.replace(/\s+/g, '');
  const radicals = Array.from(bare);

  const groups = new Map<
    string,
    {
      wazn: string;
      verbForm: string | null;
      formLabel: string;
      lemma: string;
      occurrences: number;
      sample: AttestedRootWord;
    }
  >();

  for (const w of attestedWords) {
    if (!w.wazn) continue;
    const key = `${w.wazn}|${w.lemma}`;
    const cur = groups.get(key);
    if (cur) {
      cur.occurrences += 1;
    } else {
      groups.set(key, {
        wazn: w.wazn,
        verbForm: w.verbForm,
        formLabel: w.formLabel,
        lemma: w.lemma,
        occurrences: 1,
        sample: w,
      });
    }
  }

  const attestedPatterns: SarfPatternSlot[] = [...groups.values()]
    .sort((a, b) => b.occurrences - a.occurrences || a.wazn.localeCompare(b.wazn))
    .map((g) => ({
      wazn: g.wazn,
      verbForm: g.verbForm,
      formLabel: g.formLabel,
      lemma: g.lemma,
      occurrences: g.occurrences,
      sampleArabic: g.sample.arabic,
      sampleVerseKey: g.sample.verseKey,
      sampleLocation: g.sample.location,
      sampleGloss: g.sample.gloss,
    }));

  return {
    root: bare,
    radicals,
    totalOccurrences: attestedWords.length,
    attestedPatterns,
  };
}

/**
 * Splits an attested Quranic word into ordered visual morpheme slices (proclitics -> stem -> enclitics)
 * for the Sarf Forge "Dissect the Word" interactive challenge.
 */
export function buildWordDissector(
  word: AttestedRootWord & { root: string | null },
): WordDissectorPayload {
  const proclitics: WordMorphemeSlice[] = word.clitics
    .filter((c) => c.slot.startsWith('prc'))
    .map((c) => ({
      kind: 'proclitic',
      arabic: c.arabic,
      tag: c.tag,
      slot: c.slot,
    }));

  const enclitics: WordMorphemeSlice[] = word.clitics
    .filter((c) => c.slot.startsWith('enc'))
    .map((c) => ({
      kind: 'enclitic',
      arabic: c.arabic,
      tag: c.tag,
      slot: c.slot,
    }));

  const stemSlice: WordMorphemeSlice = {
    kind: 'stem',
    arabic: word.lemma,
    tag: word.verbForm ? `form_${word.verbForm}` : word.pos,
  };

  return {
    location: word.location,
    verseKey: word.verseKey,
    arabic: word.arabic,
    root: word.root,
    radicals: word.root ? Array.from(word.root.replace(/\s+/g, '')) : [],
    lemma: word.lemma,
    wazn: word.wazn,
    verbForm: word.verbForm,
    gloss: word.gloss,
    slices: [...proclitics, stemSlice, ...enclitics],
  };
}
