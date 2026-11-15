import { useQuery } from '@tanstack/react-query';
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

export function parseWordRoot(v: unknown): WordRoot {
  const o = obj(v);
  return {
    location: str(o.location),
    root: parseRootInfo(o.root),
    lemma: strOrNull(o.lemma),
    formLabel: str(o.formLabel, 'word'),
    gloss: strOrNull(o.gloss),
  };
}

function parseOccurrence(v: unknown): RootOccurrence[] {
  const o = obj(v);
  return typeof o.location === 'string' && typeof o.verseKey === 'string'
    ? [{ location: o.location, verseKey: o.verseKey }]
    : [];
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

export const useRoot = (letters: string) =>
  useQuery<RootDetail>({
    queryKey: ['roots', 'root', letters],
    staleTime: Infinity,
    enabled: letters !== '',
    retry,
    queryFn: async ({ signal }) =>
      parseRoot(await api(`/v1/roots/${encodeURIComponent(letters)}`, { signal })),
  });

export const useRootOfTheDay = (chapter: number | null, date: string, enabled = true) =>
  useQuery<RootOfTheDay>({
    queryKey: ['roots', 'day', chapter, date],
    staleTime: Infinity,
    enabled,
    retry,
    queryFn: async ({ signal }) =>
      parseRootOfTheDay(
        await api(`/v1/roots/of-the-day?date=${date}${chapter ? `&chapter=${chapter}` : ''}`, { signal }),
      ),
  });

/** Query options for one ayah's words, shared by the hook and by `useQueries` over several ayat. */
export const ayahRootsQuery = (verseKey: string) => ({
  queryKey: ['roots', 'ayah', verseKey],
  staleTime: Infinity,
  enabled: verseKey !== '',
  retry,
  queryFn: async ({ signal }: { signal: AbortSignal }): Promise<WordRoot[]> =>
    parseAyahRoots(await api(`/v1/roots/ayah/${verseKey}`, { signal })),
});

/** All the words of an ayah in one request (the words-and-roots sheet would otherwise ask per word). */
export const useAyahRoots = (verseKey: string) => useQuery<WordRoot[]>(ayahRootsQuery(verseKey));
