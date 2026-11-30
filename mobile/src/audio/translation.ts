/** The English translation (Sahih International) read by Ibrahim Walk, one file per ayah, from everyayah.com. */
const BASE = 'https://everyayah.com/data/English/Sahih_Intnl_Ibrahim_Walk_192kbps';

export const TRANSLATION_CREDIT_URL = 'https://everyayah.com/';

/** `2:255` becomes `.../002255.mp3`. Null for a key that is not `surah:ayah`. */
export function translationUrl(verseKey: string): string | null {
  const m = /^(\d{1,3}):(\d{1,3})$/.exec(verseKey);
  if (!m) return null;
  return `${BASE}/${m[1].padStart(3, '0')}${m[2].padStart(3, '0')}.mp3`;
}
