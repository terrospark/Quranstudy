/** Where an ayah's lines run on screen, top to bottom, so the Translation card can clear all of them. */
export interface AyahBand {
  top: number;
  bottom: number;
}

/** A tap on an ayah: the ayah, the tap's screen y, and the band of its lines when the page knows it. */
export type AyahPress = (verseKey: string, pageY?: number, band?: AyahBand) => void;

/**
 * The band of every line an ayah touches, from a tap on one of them. `lineVerseKeys[i]` holds the
 * ayahs on line i; lines are `pitch` apart. An ayah's lines are always consecutive, and never cross
 * a surah banner, so counting neighbours outward is enough. The tap may land anywhere in its line,
 * so the band is padded by half a line either side.
 */
export function ayahBand(lineVerseKeys: readonly (readonly string[])[], lineIndex: number, verseKey: string, pitch: number, pageY: number): AyahBand {
  let first = lineIndex;
  let last = lineIndex;
  while (first > 0 && lineVerseKeys[first - 1]?.includes(verseKey)) first--;
  while (last < lineVerseKeys.length - 1 && lineVerseKeys[last + 1]?.includes(verseKey)) last++;
  return { top: pageY - (lineIndex - first + 0.5) * pitch, bottom: pageY + (last - lineIndex + 0.5) * pitch };
}
