import type { PictureName } from '../pictures';

/** One picture, and how it is shown: how many, where, and how large beside the others. */
export interface PictureUse {
  name: PictureName;
  /** Drawn this many times; one when absent. */
  count?: number;
  /** Near for “this”, far for “that”. */
  place?: 'near' | 'far';
  /** Big for “big”, small for “small”. */
  size?: 'big' | 'small';
}

/**
 * Which picture shows an Arabic word or line of the lessons (ADR 0030), by its exact text. A word
 * with no entry is one no picture shows: its card opens with the meaning already written.
 */
const PICTURES: Readonly<Record<string, PictureUse>> = {
  'بَيْتٌ': { name: 'house' },
  'بَابٌ': { name: 'door' },
  'كِتَابٌ': { name: 'book' },
  'قَلَمٌ': { name: 'pen' },
  'جَبَلٌ': { name: 'mountain' },
  'هَذَا كِتَابٌ.': { name: 'book' },
  'مَا هَذَا؟ هَذَا قَلَمٌ.': { name: 'pen' },
  'أَهَذَا بَابٌ؟ نَعَمْ، هَذَا بَابٌ.': { name: 'door' },
  'أَهَذَا جَبَلٌ؟ لَا، هَذَا بَيْتٌ.': { name: 'house' },
};

const BY_TEXT = new Map(Object.entries(PICTURES).map(([ar, use]) => [ar.normalize('NFC'), use]));

export const pictureFor = (ar: string): PictureUse | null => BY_TEXT.get(ar.normalize('NFC').trim()) ?? null;

/** Every text that has a picture, for the test that holds this list to the lessons. */
export const picturedTexts = (): string[] => [...BY_TEXT.keys()];

/** The picture on a rung's cover. */
const COVERS: Readonly<Record<string, PictureUse>> = {
  'b1-01': { name: 'house' },
};

export const coverPicture = (waypointId: string): PictureUse | null => COVERS[waypointId] ?? null;
