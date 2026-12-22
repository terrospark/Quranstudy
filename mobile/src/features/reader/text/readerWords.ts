import type { MessageKey } from '../../../i18n/generated/catalog';
import { t } from '../../../i18n/store';

type Params = Record<string, string | number>;
type KeysOf<Group extends string> = Extract<MessageKey, `${Group}.${string}`> extends `${Group}.${infer K}` ? K : never;

// Wording of the reader's rows and sheets, from shared/strings; read at render time so it follows the Interface Language.

/** Rows, buttons and small lines of the reader (readerWords.*). */
export const readerWords = (key: KeysOf<'readerWords'>, params?: Params) => t(`readerWords.${key}`, params);

/** What is said about a surah: where it was revealed, how many ayat (surahFacts.*). */
export const surahFacts = (key: KeysOf<'surahFacts'>, params?: Params) => t(`surahFacts.${key}`, params);

/** The way back to the ayah being recited, and the links under a surah (readerFooter.*). */
export const readerFooter = (key: KeysOf<'readerFooter'>, params?: Params) => t(`readerFooter.${key}`, params);

/** The Offline Mushaf sheet (offlineMushaf.*). */
export const offlineText = (key: KeysOf<'offlineMushaf'>, params?: Params) => t(`offlineMushaf.${key}`, params);

/** The share card (shareCard.*). */
export const shareCardText = (key: KeysOf<'shareCard'>, params?: Params) => t(`shareCard.${key}`, params);
