import { BASMALA_QCF_GLYPHS, BASMALA_QCF_PAGE, MUSHAF_BISMILLAH, bismillahForScript } from './basmala';
import type { Script } from './readerSettings';
import { useQcfPageFont } from './qcfFont';

export interface MushafBasmala {
  /** The page 1 QCF face once it is on the phone, else `family`. */
  fontFamily: string;
  /** The four 1:1 glyphs in that face, else the reader's stand-in text for `script`. */
  text: string;
  /** What a screen reader speaks: the Uthmani basmala, whichever face draws it. */
  label: string;
  /** True once it is drawn with the Mushaf's own glyphs. */
  qcf: boolean;
}

/**
 * How the reader draws the basmala: in the Uthmani script it asks for the page 1 QCF font (fetched
 * through the server like every page font) and draws 1:1's four glyphs with it; until then, or in
 * another script, it draws the reader's stand-in text in `family`.
 */
export function useMushafBasmala(script: Script, family: string, enabled = true): MushafBasmala {
  const face = useQcfPageFont(BASMALA_QCF_PAGE, enabled && script === 'uthmani');
  return face
    ? { fontFamily: face, text: BASMALA_QCF_GLYPHS, label: MUSHAF_BISMILLAH, qcf: true }
    : { fontFamily: family, text: bismillahForScript(script, family), label: MUSHAF_BISMILLAH, qcf: false };
}
