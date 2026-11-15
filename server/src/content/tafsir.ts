import { sanitizeTafsirHtml } from './tafsirHtml.js';

export const TAFSIR_LEVELS = ['simple', 'moderate', 'detailed'] as const;
export type TafsirLevel = (typeof TAFSIR_LEVELS)[number];

/** Quran Foundation tafsir resource ids for each depth. */
export const TAFSIR_RESOURCES: Record<TafsirLevel, number> = {
  simple: 817, // Tazkirul Quran
  moderate: 168, // Ma'arif al-Qur'an
  detailed: 169, // Ibn Kathir (Abridged)
};

export interface Tafsir {
  level: TafsirLevel;
  resourceId: number;
  source: string;
  verseKey: string;
  /** Every ayah the passage explains, in Quran order. Grouped passages cover several. */
  covers: string[];
  html: string;
}

const KEY = /^\d{1,3}:\d{1,3}$/;

const order = (k: string) => {
  const [c, v] = k.split(':').map(Number);
  return c! * 1000 + v!;
};

/** Shapes QF's `/tafsirs/{id}/by_ayah/{key}` response for the app. */
export function toTafsir(body: unknown, level: TafsirLevel, verseKey: string): Tafsir {
  const t = (body as { tafsir?: Record<string, unknown> } | null)?.tafsir ?? {};
  const verses = t.verses && typeof t.verses === 'object' ? Object.keys(t.verses) : [];
  const covers = [...new Set([...verses.filter((k) => KEY.test(k)), verseKey])].sort((a, b) => order(a) - order(b));
  return {
    level,
    resourceId: TAFSIR_RESOURCES[level],
    source: typeof t.resource_name === 'string' ? t.resource_name : '',
    verseKey,
    covers,
    html: sanitizeTafsirHtml(typeof t.text === 'string' ? t.text : ''),
  };
}
