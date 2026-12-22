/**
 * The basmala as the reader draws it above a surah, kept in one place so every screen that shows
 * it (the surah panel, the Study headings, a dhikr that recites a surah) draws the same one. Its
 * Arabic is never typed here: the words are 1:1 as Quran Foundation sends them.
 */
import type { Verse } from '../../api/types';
import { formatScriptText } from './MushafLines';
import type { Script } from './readerSettings';
import { wordText } from './script';

/** The basmala as the Madinah Mushaf writes it: the four word glyphs of 1:1 in the page 1 font. */
export const BASMALA_QCF_PAGE = 1;
export const BASMALA_QCF_GLYPHS = '\uFC41\uFC42\uFC43\uFC44';

/** The fetched words of 1:1 in the script and face shown, without the ayah's end marker; '' until they arrive. */
export function basmalaText(verse: Verse | undefined, script: Script, family: string): string {
  return (verse?.words ?? [])
    .filter((w) => w.charType !== 'end')
    .map((w) => formatScriptText(wordText(w, script), family))
    .join(' ');
}
