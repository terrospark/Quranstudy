import type { MessageKey } from '../../i18n/generated/catalog';
import { t } from '../../i18n/store';

type Key = Extract<MessageKey, `wordPage.${string}`> extends `wordPage.${infer K}` ? K : never;

/** Wording of the word and root pages (wordPage.* in shared/strings); read at render time. */
export const wordPageText = (key: Key, params?: Record<string, string | number>) => t(`wordPage.${key}`, params);
