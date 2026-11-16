import { useQuery } from '@tanstack/react-query';
import { api } from './client';

export const TAFSIR_LEVELS = ['simple', 'moderate', 'detailed'] as const;
export type TafsirLevel = (typeof TAFSIR_LEVELS)[number];
export const TAFSIR_LANGUAGES = ['en', 'ar', 'ur'] as const;
export type TafsirLanguage = (typeof TAFSIR_LANGUAGES)[number];

export const isTafsirLevel = (v: unknown): v is TafsirLevel =>
  typeof v === 'string' && (TAFSIR_LEVELS as readonly string[]).includes(v);

export interface Tafsir {
  level: TafsirLevel;
  source: string;
  verseKey: string;
  /** Ayahs the passage explains, in order; a grouped passage covers several. */
  covers: string[];
  /** Sanitised by the server to p, br, b, i, h1–h4, span, sup, lists and blockquote. */
  html: string;
}

const KEY = /^\d{1,3}:\d{1,3}$/;

export function parseTafsir(raw: unknown, level: TafsirLevel, verseKey: string): Tafsir {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const covers = Array.isArray(o.covers) ? o.covers.filter((k): k is string => typeof k === 'string' && KEY.test(k)) : [];
  return {
    level,
    source: typeof o.source === 'string' ? o.source : '',
    verseKey,
    covers: covers.length > 0 ? covers : [verseKey],
    html: typeof o.html === 'string' ? o.html : '',
  };
}

export const tafsirQueryKey = (level: TafsirLevel, verseKey: string, language: TafsirLanguage = 'en') =>
  ['tafsir', language, level, verseKey] as const;

/** One tafsir passage. `enabled: false` keeps it from fetching until it is wanted. */
export function useTafsir(level: TafsirLevel, verseKey: string, enabled = true, language: TafsirLanguage = 'en') {
  return useQuery<Tafsir>({
    queryKey: tafsirQueryKey(level, verseKey, language),
    enabled: enabled && KEY.test(verseKey),
    staleTime: 24 * 60 * 60 * 1000,
    queryFn: async ({ signal }) =>
      parseTafsir(await api(`/v1/content/tafsir/${level}/${verseKey}?lang=${language}`, { signal }), level, verseKey),
  });
}

/** The first and last ayah of a covered range as "2:2–5" (or "2:3" for one ayah). */
export function coversLabel(covers: string[]): { plural: boolean; text: string } {
  const first = covers[0] ?? '';
  const last = covers[covers.length - 1] ?? first;
  if (first === last) return { plural: false, text: first };
  const [c1] = first.split(':');
  const [c2, v2] = last.split(':');
  return { plural: true, text: c1 === c2 ? `${first}–${v2}` : `${first}–${last}` };
}
