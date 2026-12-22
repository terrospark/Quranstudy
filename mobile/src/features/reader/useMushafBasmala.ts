import { useVerseRange } from '../../api/queries';
import { BASMALA_QCF_GLYPHS, BASMALA_QCF_PAGE, basmalaText } from './basmala';
import type { Script } from './readerSettings';
import { useQcfPageFont } from './qcfFont';

export interface MushafBasmala {
  /** The page 1 QCF face once it is on the phone, else `family`. */
  fontFamily: string;
  /** The four 1:1 glyphs in that face, else the fetched words of 1:1 in `script`; '' until they arrive. */
  text: string;
  /** What a screen reader speaks: the fetched Uthmani text of 1:1; '' until it arrives. */
  label: string;
  /** True once it is drawn with the Mushaf's own glyphs. */
  qcf: boolean;
}

/**
 * How the reader draws the basmala: in the Uthmani script it asks for the page 1 QCF font (fetched
 * through the server like every page font) and draws 1:1's four glyphs with it; until then, or in
 * another script, it draws the words of 1:1 as fetched, in `family`. The ayah is asked for as a
 * range because ranges are kept on the phone, so the basmala is there without a connection too.
 */
export function useMushafBasmala(script: Script, family: string, enabled = true): MushafBasmala {
  const face = useQcfPageFont(BASMALA_QCF_PAGE, enabled && script === 'uthmani');
  const verse = useVerseRange(1, 1, enabled ? 1 : 0).data?.[0];
  const label = verse?.textUthmani ?? '';
  return face
    ? { fontFamily: face, text: BASMALA_QCF_GLYPHS, label, qcf: true }
    : { fontFamily: family, text: basmalaText(verse, script, family), label, qcf: false };
}
