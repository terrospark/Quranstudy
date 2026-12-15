import { GROUND } from './content/ground';
import { LEVEL1 } from './content/level1';
import { LEVEL2 } from './content/level2';
import { LEVEL3 } from './content/level3';

/**
 * The chapters of the Arabic Ladder (ADR 0015, ADR 0022), one per rung. Levels 1 to 3 follow the
 * lessons of Books 1 to 3 of Dr. V. Abdur Rahim's Madinah Arabic course: the same point, in the
 * same order. Everything here (explanation, words, example sentences) is written fresh for Jariya.
 * Nothing is copied from the books. Each level's chapters live in content/.
 *
 * This is plain Arabic for learning the language, NOT Quran. It is shown in the Arabic UI font and
 * always labelled "not from the Quran". No Quran text may be typed here.
 */
export interface ArEn {
  ar: string;
  en: string;
}

export interface Chapter {
  /** The waypoint id in route.ts. */
  id: string;
  /** The explanation, one short paragraph each. */
  teach: readonly string[];
  words: readonly ArEn[];
  examples: readonly ArEn[];
}


export const CHAPTERS: readonly Chapter[] = [...GROUND, ...LEVEL1, ...LEVEL2, ...LEVEL3];

export const chapterFor = (id: string) => CHAPTERS.find((c) => c.id === id);
