import type { TafsirLanguage, TafsirLevel } from '../../api/tafsir';

export interface TafsirBook {
  language: TafsirLanguage;
  level: TafsirLevel;
  /** The book's name, as the Learner chooses it. */
  name: string;
}

/**
 * The tafsir books Jariya serves, one per language and depth. Mirrors the server's
 * TAFSIR_RESOURCES (server/src/content/tafsir.ts): choosing a book picks its language and depth.
 */
export const TAFSIR_BOOKS: readonly TafsirBook[] = [
  { language: 'en', level: 'simple', name: 'Tazkirul Quran' },
  { language: 'en', level: 'moderate', name: "Ma'arif al-Qur'an" },
  { language: 'en', level: 'detailed', name: 'Ibn Kathir (Abridged)' },
  { language: 'ar', level: 'simple', name: 'التفسير الميسر' },
  { language: 'ar', level: 'moderate', name: 'تفسير السعدي' },
  { language: 'ar', level: 'detailed', name: 'تفسير ابن كثير' },
];

export const bookFor = (language: TafsirLanguage, level: TafsirLevel) =>
  TAFSIR_BOOKS.find((b) => b.language === language && b.level === level) ?? TAFSIR_BOOKS[0]!;
