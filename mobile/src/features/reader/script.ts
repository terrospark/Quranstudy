import type { Script } from './readerSettings';

/** The script choices, as the settings control lists them. */
export const SCRIPTS: readonly { value: Script; label: string; description: string; preview: string }[] = [
  { value: 'uthmani', label: 'Uthmani', description: 'Uthmani script in Amiri Quran', preview: 'بِسْمِ ٱللَّهِ' },
  { value: 'naskh', label: 'Naskh', description: 'Same Uthmani text in Scheherazade New, a clearer book face', preview: 'بِسْمِ ٱللَّهِ' },
  { value: 'imlaei', label: 'Modern spelling', description: 'Everyday Arabic spelling in Scheherazade New', preview: 'بِسْمِ اللَّهِ' },
  { value: 'indopak', label: 'IndoPak', description: 'IndoPak Quran spelling in a Nastaliq face', preview: 'بِسۡمِ اللَّهِ' },
];

/** How one script is drawn: its font, its size relative to the reader's text size, and its line height. */
export interface ArabicFace {
  family: string;
  /** Multiplies the Arabic font size: Nastaliq letters are larger than Naskh at the same size. */
  sizeFactor: number;
  /** Line height as a multiple of the font size; Nastaliq stacks tall, so it needs more. */
  lineRatio: number;
}

const FACES: Record<Script, ArabicFace> = {
  uthmani: { family: 'AmiriQuran', sizeFactor: 1, lineRatio: 2.1 },
  naskh: { family: 'ScheherazadeNew', sizeFactor: 1, lineRatio: 2.2 },
  imlaei: { family: 'ScheherazadeNew', sizeFactor: 1, lineRatio: 2.2 },
  indopak: { family: 'NotoNastaliqUrdu', sizeFactor: 0.9, lineRatio: 3.2 },
};

export const arabicFace = (script: Script): ArabicFace => FACES[script];

/**
 * The face printed Mushaf pages are set in. Uthmanic Hafs is drawn to the Madinah print's
 * own line breaks, so a printed line fills the measure at a larger size than Amiri does.
 * Every script gets a 15-line Mushaf leading ratio so Naskh, Modern spelling, and IndoPak
 * fill the printed page block cleanly without shrinking to fit tall verse-list cell ratios.
 */
const MUSHAF_FACES: Record<Script, ArabicFace> = {
  uthmani: { family: 'UthmanicHafs', sizeFactor: 1, lineRatio: 1.35 },
  naskh: { family: 'ScheherazadeNew', sizeFactor: 1, lineRatio: 1.48 },
  imlaei: { family: 'ScheherazadeNew', sizeFactor: 1, lineRatio: 1.48 },
  indopak: { family: 'NotoNastaliqUrdu', sizeFactor: 0.92, lineRatio: 1.72 },
};

export const mushafFace = (script: Script): ArabicFace => MUSHAF_FACES[script];

/** The word's Arabic in the chosen script; Uthmani whenever the source spelling is unavailable. */
export const wordText = (
  word: { textUthmani: string; textIndopak?: string; textImlaei?: string },
  script: Script,
): string => {
  if (script === 'indopak') return word.textIndopak || word.textUthmani;
  if (script === 'imlaei') return word.textImlaei || word.textUthmani;
  return word.textUthmani;
};
