import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, api } from './client';
import { LIVE_STALE_MS, localDate } from './queries';
import { writeOrQueue } from '../sync/queue';

// Arabic grammar practice. Mirrors server/src/grammar/bank.ts. Parsers never throw: an invalid
// item or topic is dropped, anything else falls back to an empty value.

export type GrammarLevel = 'beginner' | 'intermediate';
export type GrammarSource = { kind: 'invented' } | { kind: 'quran'; chapter: number; verse: number };

export interface GrammarExample {
  arabic: string;
  english: string;
}

export interface GrammarTopic {
  id: string;
  level: GrammarLevel;
  order: number;
  title: string;
  arabicTerm: string;
  transliteration: string;
  rule: string;
  examples: [GrammarExample, GrammarExample];
}

interface ItemBase {
  id: string;
  topic: string;
  prompt: string;
  explanation: string;
  source: GrammarSource;
}

/** A Quran item asked on the printed Mushaf: `marked` is the 1-based QF word position framed. */
export interface GrammarMushaf {
  marked: number;
}

export type GrammarItem =
  | (ItemBase & { type: 'multiple_choice'; arabic?: string; mushaf?: GrammarMushaf; options: string[]; answer: number })
  /** Tap a word of the ayah (its `source`) on the Mushaf; `answer` is 0-based, QF position answer + 1. */
  | (ItemBase & { type: 'tap_mushaf'; wordCount: number; answer: number })
  | (ItemBase & { type: 'tap_word'; words: string[]; answer: number })
  | (ItemBase & { type: 'choose_ending'; arabic: string; options: string[]; answer: number })
  | (ItemBase & { type: 'build_sentence'; english: string; tokens: string[] })
  | (ItemBase & { type: 'find_root'; word: string; options: string[]; answer: number });

export interface GrammarCatalog {
  version: number;
  topics: GrammarTopic[];
  items: GrammarItem[];
  byId: Map<string, GrammarItem>;
}

export interface GrammarTopicProgress {
  new: number;
  learning: number;
  mastered: number;
}

export interface GrammarProgress {
  /** By topic id; a topic the server did not report is absent. */
  topics: Record<string, GrammarTopicProgress>;
  /** By item id: only items the learner has started. */
  items: Record<string, { state: 'learning' | 'mastered'; dueOn: string }>;
}

export const grammarCatalogKey = ['grammar', 'catalog'] as const;
export const grammarProgressKey = (learnerId: string | null) => ['grammar', 'progress', learnerId] as const;

/** The server caches the bank for an hour. */
const CATALOG_STALE_MS = 60 * 60 * 1000;

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.trunc(v)) : 0);
const nonEmpty = (v: unknown): v is string => typeof v === 'string' && v !== '';
const list = (v: unknown, min: number, max: number): string[] | null =>
  Array.isArray(v) && v.length >= min && v.length <= max && v.every(nonEmpty) ? (v as string[]) : null;
/** 2 to 4 distinct options. */
const optionList = (v: unknown): string[] | null => {
  const options = list(v, 2, 4);
  return options && new Set(options).size === options.length ? options : null;
};
const inRange = (answer: unknown, length: number): answer is number => isInt(answer) && answer >= 0 && answer < length;

function parseSource(v: unknown): GrammarSource | null {
  if (!isObj(v)) return null;
  if (v.kind === 'invented') return { kind: 'invented' };
  if (v.kind === 'quran' && isInt(v.chapter) && isInt(v.verse) && v.verse >= 1) {
    return { kind: 'quran', chapter: v.chapter, verse: v.verse };
  }
  return null;
}

function parseExample(v: unknown): GrammarExample | null {
  return isObj(v) && nonEmpty(v.arabic) && nonEmpty(v.english) ? { arabic: v.arabic, english: v.english } : null;
}

function parseTopic(raw: unknown): GrammarTopic | null {
  if (!isObj(raw)) return null;
  const { id, level, order, title, arabicTerm, transliteration, rule } = raw;
  const examples = Array.isArray(raw.examples) ? raw.examples.map(parseExample) : [];
  const [first, second] = examples;
  if (
    !nonEmpty(id) || (level !== 'beginner' && level !== 'intermediate') || !isInt(order) ||
    !nonEmpty(title) || !nonEmpty(arabicTerm) || !nonEmpty(transliteration) || !nonEmpty(rule) ||
    examples.length !== 2 || !first || !second
  ) {
    return null;
  }
  return { id, level, order, title, arabicTerm, transliteration, rule, examples: [first, second] };
}

function parseItem(raw: unknown): GrammarItem | null {
  if (!isObj(raw)) return null;
  const source = parseSource(raw.source);
  if (!nonEmpty(raw.id) || !nonEmpty(raw.topic) || !nonEmpty(raw.prompt) || !nonEmpty(raw.explanation) || !source) {
    return null;
  }
  const base = { id: raw.id, topic: raw.topic, prompt: raw.prompt, explanation: raw.explanation, source };
  switch (raw.type) {
    case 'multiple_choice': {
      const options = optionList(raw.options);
      if (!options || !inRange(raw.answer, options.length)) return null;
      if (raw.arabic !== undefined && !nonEmpty(raw.arabic)) return null;
      if (raw.mushaf !== undefined) {
        const marked = isObj(raw.mushaf) ? raw.mushaf.marked : undefined;
        // Drawn on the Mushaf: a Quran item with no retyped Arabic.
        if (!isInt(marked) || marked < 1 || source.kind !== 'quran' || raw.arabic !== undefined) return null;
        return { ...base, type: 'multiple_choice', mushaf: { marked }, options, answer: raw.answer };
      }
      // Learner-visible Quran text comes only from Quran Foundation: a typed Quran item is dropped.
      if (source.kind === 'quran') return null;
      return { ...base, type: 'multiple_choice', ...(raw.arabic !== undefined && { arabic: raw.arabic }), options, answer: raw.answer };
    }
    case 'tap_mushaf': {
      if (source.kind !== 'quran' || !isInt(raw.wordCount) || raw.wordCount < 2) return null;
      if (!inRange(raw.answer, raw.wordCount)) return null;
      return { ...base, type: 'tap_mushaf', wordCount: raw.wordCount, answer: raw.answer };
    }
    case 'tap_word': {
      if (source.kind === 'quran') return null;
      const words = list(raw.words, 2, 12);
      if (!words || !inRange(raw.answer, words.length)) return null;
      return { ...base, type: 'tap_word', words, answer: raw.answer };
    }
    case 'choose_ending': {
      if (source.kind === 'quran') return null;
      const options = optionList(raw.options);
      if (!options || !nonEmpty(raw.arabic) || !inRange(raw.answer, options.length)) return null;
      return { ...base, type: 'choose_ending', arabic: raw.arabic, options, answer: raw.answer };
    }
    case 'build_sentence': {
      if (source.kind === 'quran') return null;
      const tokens = list(raw.tokens, 2, 12);
      if (!tokens || !nonEmpty(raw.english)) return null;
      return { ...base, type: 'build_sentence', english: raw.english, tokens };
    }
    case 'find_root': {
      if (source.kind === 'quran') return null;
      const options = optionList(raw.options);
      if (!options || !nonEmpty(raw.word) || !inRange(raw.answer, options.length)) return null;
      return { ...base, type: 'find_root', word: raw.word, options, answer: raw.answer };
    }
    default:
      return null;
  }
}

/** Valid topics sorted by level (beginner first) then `order`; invalid items are dropped. */
export function parseGrammarCatalog(json: unknown): GrammarCatalog {
  const j = isObj(json) ? json : {};
  const topics = (Array.isArray(j.topics) ? j.topics : [])
    .map(parseTopic)
    .filter((t): t is GrammarTopic => t !== null)
    .sort((a, b) => (a.level === b.level ? a.order - b.order : a.level === 'beginner' ? -1 : 1));
  const items = (Array.isArray(j.items) ? j.items : []).map(parseItem).filter((i): i is GrammarItem => i !== null);
  return {
    version: isInt(j.version) ? j.version : 0,
    topics,
    items,
    byId: new Map(items.map((item) => [item.id, item])),
  };
}

export function parseGrammarProgress(json: unknown): GrammarProgress {
  const j = isObj(json) ? json : {};
  const progress: GrammarProgress = { topics: {}, items: {} };
  for (const t of Array.isArray(j.topics) ? j.topics : []) {
    if (!isObj(t) || !nonEmpty(t.topic)) continue;
    progress.topics[t.topic] = { new: count(t.new), learning: count(t.learning), mastered: count(t.mastered) };
  }
  for (const i of Array.isArray(j.items) ? j.items : []) {
    if (!isObj(i) || !nonEmpty(i.item_id) || (i.state !== 'learning' && i.state !== 'mastered')) continue;
    progress.items[i.item_id] = { state: i.state, dueOn: str(i.due_on) };
  }
  return progress;
}

export const useGrammarCatalog = () =>
  useQuery<GrammarCatalog>({
    queryKey: grammarCatalogKey,
    staleTime: CATALOG_STALE_MS,
    queryFn: async ({ signal }) => parseGrammarCatalog(await api('/v1/grammar', { signal })),
  });

export const useGrammarProgress = (learnerId: string | null) =>
  useQuery<GrammarProgress>({
    queryKey: grammarProgressKey(learnerId),
    staleTime: LIVE_STALE_MS,
    enabled: !!learnerId,
    queryFn: async ({ signal }) =>
      parseGrammarProgress(await api(`/v1/learners/${learnerId}/grammar/progress`, { signal })),
  });

export interface GrammarReviewInput {
  itemId: string;
  correctFirstTry: boolean;
  usedHint: boolean;
  requestId: string;
}

/** Sends the first check of a question; offline it is queued and replays with the same request id. */
export function useReviewGrammarItem(learnerId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: GrammarReviewInput) => {
      if (!learnerId) throw new ApiError(0, 'no_learner', 'Choose a learner first.');
      const path = `/v1/learners/${learnerId}/grammar/items/${encodeURIComponent(input.itemId)}/review`;
      const body = {
        correct_first_try: input.correctFirstTry,
        used_hint: input.usedHint,
        request_id: input.requestId,
        date: localDate(),
      };
      const { queued } = await writeOrQueue<Record<string, unknown>>(
        { type: 'grammar_item_review', path, method: 'POST', body, learnerId, requestId: input.requestId },
        () => api(path, { method: 'POST', body }),
        {},
      );
      return { queued };
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: grammarProgressKey(learnerId) });
    },
  });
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

export interface PlaygroundResponse {
  chapter: number;
  verse: number;
  questions: PlaygroundQuestion[];
}

export function useGrammarPlayground(chapter: number, verse: number, enabled: boolean) {
  return useQuery({
    queryKey: ['grammar-playground', chapter, verse],
    enabled,
    staleTime: 60 * 60 * 1000,
    queryFn: ({ signal }) =>
      api<PlaygroundResponse>(`/v1/grammar/playground?chapter=${chapter}&verse=${verse}`, { signal }),
  });
}
