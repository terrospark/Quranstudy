/**
 * Converts Tanzil `text_uthmani` codepoints to KFGQPC `UthmanicHafs` codepoints.
 * In `UthmanicHafs1Ver18.ttf`:
 * - Arabic-Indic digits automatically ligate into an ornate ayah medallion, while `U+06DD` (`۝`)
 *   is a separate empty medallion; stripping `۝` from markers avoids double medallions.
 * - `U+06E1` (`ۡ`) is the Quranic sukun, whereas `U+0652` (`ْ`) is the silent rounded zero and
 *   `U+06DF` (`۟`) is unmapped (`.notdef` dotted circle).
 */
export function uthmanicHafsText(text: string, marker = false): string {
  if (marker) return text.replace(/\u06dd/g, '').trim() || text;
  if (/\u06e1/.test(text)) return text.replace(/&gt;|&lt;/g, '');
  return text
    .replace(/&gt;|&lt;/g, '')
    .replace(/\u0652/g, '\u06e1')
    .replace(/\u06df/g, '\u0652')
    .replace(/\u064b\u06ed/g, '\u0657')
    .replace(/\u064c\u06ed/g, '\u065e')
    .replace(/\u064d\u06ed/g, '\u0650\u06ed')
    .replace(/\u064d\u06e2/g, '\u0656')
    .replace(/\u064c\u06e2/g, '\u064f\u06e2')
    .replace(/\u064b\u06e2/g, '\u064e\u06e2')
    .replace(/\u0640\u0670/g, '\u0670')
    .replace(/\u0640\u0654\u064e\u0627/g, '\u0623\u0653')
    .replace(/ +([\u06d6-\u06dc])/g, '$1');
}
