import { useEffect } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import { ApiError } from './errors';

// Root data is reference content, like chapters: it never changes while the app runs.
// Parsers never throw: anything missing or of the wrong type falls back to a safe default.

export interface RootInfo {
  letters: string;
  occurrences: number;
  forms: number;
  meaning: string[];
}
/** One of the root's other words, with its most common meaning. */
export interface RelatedWord {
  lemma: string;
  meaning: string;
}
export interface WordRoot {
  location: string;
  root: RootInfo | null;
  lemma: string | null;
  formLabel: string;
  gloss: string | null;
  /** What this word means wherever it appears (most common first); absent from an older server. */
  meanings?: string[];
  /** The root's two most frequent other words; absent from an older server. */
  siblings?: RelatedWord[];
}
export interface RootOccurrence {
  location: string;
  verseKey: string;
}
export interface RootForm {
  lemma: string | null;
  formLabel: string;
  gloss: string | null;
  count: number;
  occurrences: RootOccurrence[];
}
export interface RootDetail {
  letters: string;
  occurrences: number;
  meaning: string[];
  forms: RootForm[];
}
export interface RootOfTheDay {
  letters: string;
  meaning: string[];
  words: { location: string; gloss: string | null }[];
}
export interface WordGrammar {
  location: string;
  lemma: string | null;
  pos: string;
  verbForm: string | null;
  aspect: 'perfect' | 'imperfect' | 'imperative' | null;
  person: string | null;
  gender: string | null;
  number: string | null;
  mood: string | null;
  voice: string | null;
  case: string | null;
  state: string | null;
  participle: string | null;
  verbalNoun: boolean;
  prefixes: string[];
  suffixes: string[];
  line: string;
}
export interface LemmaParadigmForm {
  aspect: 'perfect' | 'imperfect' | 'imperative';
  person: string;
  gender: string | null;
  number: string | null;
  voice: string | null;
  count: number;
  occurrences: RootOccurrence[];
}
export interface LemmaInfo {
  lemma: string;
  count: number;
  occurrences: RootOccurrence[];
  paradigm: LemmaParadigmForm[] | null;
}

/** One use of a lemma anywhere in the Qur'an, with the full count of its surah. */
export interface LemmaOccurrence {
  chapter: number;
  verse: number;
  /** How many times the lemma appears in this whole surah (not just on this page). */
  chapterCount: number;
  location: string;
  word: string;
  gloss: string | null;
  translation: string | null;
}
export interface LemmaOccurrencesPage {
  lemma: string;
  total: number;
  next: string | null;
  occurrences: LemmaOccurrence[];
}

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const obj = (v: unknown): Json => (isObj(v) ? v : {});
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const strOrNull = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : 0);
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];

function parseRootInfo(v: unknown): RootInfo | null {
  if (!isObj(v) || typeof v.letters !== 'string' || v.letters === '') return null;
  return {
    letters: v.letters,
    occurrences: num(v.occurrences),
    forms: num(v.forms),
    meaning: strings(v.meaning),
  };
}

function parseSiblings(v: unknown): RelatedWord[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter(isObj)
    .filter((s) => typeof s.lemma === 'string' && s.lemma !== '' && typeof s.meaning === 'string')
    .map((s) => ({ lemma: s.lemma as string, meaning: s.meaning as string }));
}

export function parseWordRoot(v: unknown): WordRoot {
  const o = obj(v);
  const meanings = strings(o.meanings);
  const siblings = parseSiblings(o.siblings);
  return {
    location: str(o.location),
    root: parseRootInfo(o.root),
    lemma: strOrNull(o.lemma),
    formLabel: str(o.formLabel, 'word'),
    gloss: strOrNull(o.gloss),
    ...(meanings.length > 0 ? { meanings } : {}),
    ...(siblings.length > 0 ? { siblings } : {}),
  };
}

export function parseWordGrammar(v: unknown): WordGrammar {
  const o = obj(v);
  const aspect = o.aspect;
  return {
    location: str(o.location),
    lemma: strOrNull(o.lemma),
    pos: str(o.pos),
    verbForm: strOrNull(o.verbForm),
    aspect:
      aspect === 'perfect' || aspect === 'imperfect' || aspect === 'imperative' ? aspect : null,
    person: strOrNull(o.person),
    gender: strOrNull(o.gender),
    number: strOrNull(o.number),
    mood: strOrNull(o.mood),
    voice: strOrNull(o.voice),
    case: strOrNull(o.case),
    state: strOrNull(o.state),
    participle: strOrNull(o.participle),
    verbalNoun: o.verbalNoun === true,
    prefixes: strings(o.prefixes),
    suffixes: strings(o.suffixes),
    line: str(o.line),
  };
}

function parseOccurrence(v: unknown): RootOccurrence[] {
  const o = obj(v);
  return typeof o.location === 'string' && typeof o.verseKey === 'string'
    ? [{ location: o.location, verseKey: o.verseKey }]
    : [];
}

export function parseLemma(v: unknown): LemmaInfo {
  const o = obj(v);
  const paradigm = Array.isArray(o.paradigm)
    ? o.paradigm.filter(isObj).flatMap((f): LemmaParadigmForm[] => {
        const aspect = f.aspect;
        if (aspect !== 'perfect' && aspect !== 'imperfect' && aspect !== 'imperative') return [];
        return [{
          aspect,
          person: str(f.person),
          gender: strOrNull(f.gender),
          number: strOrNull(f.number),
          voice: strOrNull(f.voice),
          count: num(f.count),
          occurrences: (Array.isArray(f.occurrences) ? f.occurrences : []).flatMap(parseOccurrence),
        }];
      })
    : null;
  return {
    lemma: str(o.lemma),
    count: num(o.count),
    occurrences: (Array.isArray(o.occurrences) ? o.occurrences : []).flatMap(parseOccurrence),
    paradigm,
  };
}

export function parseLemmaOccurrences(v: unknown): LemmaOccurrencesPage {
  const o = obj(v);
  return {
    lemma: str(o.lemma),
    total: num(o.total),
    next: strOrNull(o.next),
    occurrences: (Array.isArray(o.occurrences) ? o.occurrences : [])
      .filter(isObj)
      .filter((w) => typeof w.location === 'string' && num(w.chapter) > 0 && num(w.verse) > 0)
      .map((w) => ({
        chapter: num(w.chapter),
        verse: num(w.verse),
        chapterCount: num(w.chapterCount),
        location: w.location as string,
        word: str(w.word),
        gloss: strOrNull(w.gloss),
        translation: strOrNull(w.translation),
      })),
  };
}

export function parseRoot(v: unknown): RootDetail {
  const o = obj(v);
  return {
    letters: str(o.letters),
    occurrences: num(o.occurrences),
    meaning: strings(o.meaning),
    forms: (Array.isArray(o.forms) ? o.forms : []).filter(isObj).map((f) => ({
      lemma: strOrNull(f.lemma),
      formLabel: str(f.formLabel, 'word'),
      gloss: strOrNull(f.gloss),
      count: num(f.count),
      occurrences: (Array.isArray(f.occurrences) ? f.occurrences : []).flatMap(parseOccurrence),
    })),
  };
}

export function parseRootOfTheDay(v: unknown): RootOfTheDay {
  const o = obj(v);
  return {
    letters: str(o.letters),
    meaning: strings(o.meaning),
    words: (Array.isArray(o.words) ? o.words : [])
      .filter(isObj)
      .filter((w) => typeof w.location === 'string')
      .map((w) => ({
        location: w.location as string,
        gloss: strOrNull(w.gloss),
      })),
  };
}

/** Every word of one ayah, as the server returns it (the root's meaning is left empty there). */
export function parseAyahRoots(v: unknown): WordRoot[] {
  const words = obj(v).words;
  return (Array.isArray(words) ? words : [])
    .filter(isObj)
    .map(parseWordRoot)
    .filter((w) => w.location !== '');
}

/** True when the server has no root data yet (the import has not been run). */
export function isRootsUnavailable(error: unknown): boolean {
  return error instanceof ApiError && error.status === 503 && error.code === 'roots_unavailable';
}

/** Not worth retrying when the data is simply not there yet; otherwise the app's usual rule. */
const retry = (count: number, error: unknown) =>
  !isRootsUnavailable(error) &&
  !(error instanceof ApiError && error.status >= 400 && error.status < 500) &&
  count < 2;

export const useWordRoot = (location: string) =>
  useQuery<WordRoot>({
    queryKey: ['roots', 'word', location],
    staleTime: Infinity,
    enabled: location !== '',
    retry,
    queryFn: async ({ signal }) => parseWordRoot(await api(`/v1/roots/word/${location}`, { signal })),
  });

export const useWordGrammar = (location: string) =>
  useQuery<WordGrammar>({
    queryKey: ['roots', 'grammar', location],
    staleTime: Infinity,
    enabled: location !== '',
    retry,
    queryFn: async ({ signal }) =>
      parseWordGrammar(await api(`/v1/roots/grammar/${location}`, { signal })),
  });

export const useLemma = (lemma: string) =>
  useQuery<LemmaInfo>({
    queryKey: ['roots', 'lemma', lemma],
    staleTime: Infinity,
    enabled: lemma !== '',
    retry,
    queryFn: async ({ signal }) =>
      parseLemma(await api(`/v1/roots/lemma/${encodeURIComponent(lemma)}`, { signal })),
  });

/** Every occurrence of a lemma, one page at a time (the server pages by offset). */
export const useLemmaOccurrences = (lemma: string) =>
  useInfiniteQuery<
    LemmaOccurrencesPage,
    Error,
    { pages: LemmaOccurrencesPage[]; pageParams: unknown[] },
    unknown[],
    string | null
  >({
    queryKey: ['roots', 'lemma-occurrences', lemma],
    staleTime: Infinity,
    enabled: lemma !== '',
    retry,
    initialPageParam: null,
    getNextPageParam: (last) => last.next,
    queryFn: async ({ pageParam, signal }) =>
      parseLemmaOccurrences(
        await api(
          `/v1/roots/lemma/${encodeURIComponent(lemma)}/occurrences${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ''}`,
          { signal },
        ),
      ),
  });

export const useRoot = (letters: string) =>
  useQuery<RootDetail>({
    queryKey: ['roots', 'root', letters],
    staleTime: Infinity,
    enabled: letters !== '',
    retry,
    queryFn: async ({ signal }) =>
      parseRoot(await api(`/v1/roots/${encodeURIComponent(letters)}`, { signal })),
  });

/** Query options for the root of a day, shared by the hook and by the fetch of the next day's ahead of time. */
export const rootOfTheDayQuery = (chapter: number | null, date: string) => ({
  queryKey: ['roots', 'day', chapter, date] as const,
  staleTime: Infinity,
  retry,
  queryFn: async ({ signal }: { signal: AbortSignal }): Promise<RootOfTheDay> =>
    parseRootOfTheDay(
      await api(`/v1/roots/of-the-day?date=${date}${chapter ? `&chapter=${chapter}` : ''}`, { signal }),
    ),
});

export const useRootOfTheDay = (chapter: number | null, date: string, enabled = true) =>
  useQuery<RootOfTheDay>({ ...rootOfTheDayQuery(chapter, date), enabled });

/** Fetches the root of `date` once `ready`, so a new day opens with its card already drawn. */
export function usePrefetchRootOfTheDay(chapter: number | null, date: string, ready: boolean) {
  const client = useQueryClient();
  useEffect(() => {
    if (ready) void client.prefetchQuery(rootOfTheDayQuery(chapter, date));
  }, [client, chapter, date, ready]);
}

/** Query options for one ayah's words, shared by the hook and by `useQueries` over several ayat. */
export const ayahRootsQuery = (verseKey: string, enabled = true) => ({
  queryKey: ['roots', 'ayah', verseKey],
  staleTime: Infinity,
  enabled: verseKey !== '' && enabled,
  retry,
  queryFn: async ({ signal }: { signal: AbortSignal }): Promise<WordRoot[]> =>
    parseAyahRoots(await api(`/v1/roots/ayah/${verseKey}`, { signal })),
});

/** All the words of an ayah in one request (the words-and-roots sheet would otherwise ask per word). */
export const useAyahRoots = (verseKey: string, enabled = true) =>
  useQuery<WordRoot[]>(ayahRootsQuery(verseKey, enabled));
