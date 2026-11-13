import type { Script } from './readerSettings';

/** The script choices, as the settings control lists them. */
export const SCRIPTS: readonly { value: Script; label: string }[] = [
  { value: 'uthmani', label: 'Uthmani' },
  { value: 'indopak', label: 'IndoPak' },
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
  // Noto Nastaliq Urdu (SIL OFL): the South Asian Nastaliq look. To use a plainer face instead,
  // change this one entry (Scheherazade New renders the same text in Naskh).
  indopak: { family: 'NotoNastaliqUrdu', sizeFactor: 0.9, lineRatio: 3.2 },
};

export const arabicFace = (script: Script): ArabicFace => FACES[script];

/** The word's Arabic in the chosen script; Uthmani when the source gave no IndoPak spelling. */
export const wordText = (word: { textUthmani: string; textIndopak?: string }, script: Script): string =>
  script === 'indopak' ? word.textIndopak || word.textUthmani : word.textUthmani;
