/**
 * The basmala as the reader draws it above a surah, kept in one place so every screen that shows
 * it (the reader's surah panel, a dhikr that recites a surah) draws the same Mushaf basmala and
 * no second copy of its Arabic is ever typed. Pure: the build scripts import it too.
 */
import type { Script } from './readerSettings';
import { uthmanicHafsText } from './uthmanicHafsText';

export const MUSHAF_BISMILLAH = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ';
const MUSHAF_BISMILLAH_IMLAEI = 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ';
const MUSHAF_BISMILLAH_INDOPAK = 'بِسۡمِ اللّٰهِ الرَّحۡمٰنِ الرَّحِيۡمِ';

/**
 * The basmala as the Madinah Mushaf writes it: the four word glyphs of 1:1 in the page 1 font.
 * Used once that font is on the phone; until then the typed text stands in.
 */
export const BASMALA_QCF_PAGE = 1;
export const BASMALA_QCF_GLYPHS = '\uFC41\uFC42\uFC43\uFC44';

/** The stand-in text while the page 1 font is not on the phone, in the script and face shown. */
export function bismillahForScript(script: Script, family: string): string {
  if (script === 'indopak') return MUSHAF_BISMILLAH_INDOPAK;
  if (script === 'imlaei') return MUSHAF_BISMILLAH_IMLAEI;
  if (family === 'UthmanicHafs') return uthmanicHafsText(MUSHAF_BISMILLAH);
  return MUSHAF_BISMILLAH;
}
