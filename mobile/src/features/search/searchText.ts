import { formatMessage } from '../../i18n/format';
import { currentLanguage, t } from '../../i18n/store';
import { readerTranslationLanguage } from '../reader/translations';

type Key = 'title' | 'placeholder' | 'jumpTag' | 'openAyah' | 'emptyTitle' | 'searchFor' | 'searching' | 'failed' | 'noMatches' | 'resultCount' | 'results' | 'moreResults' | 'rankLabel' | 'loadingTranslation' | 'translationFailed' | 'translationMissing';

export const searchText = (key: Key, params?: Record<string, string | number>) => t(`searchScreen.${key}`, params);

const TOPICS = ['topicMercy', 'topicPatience', 'topicLight', 'topicGuidance'] as const;
const AYAT = ['2:255', '67:1'] as const;

/**
 * The suggested searches: what each says, and what it searches for. Arabic words are looked up in the
 * Quran itself; other words are looked up in the chosen translation, so they are sent in its language
 * (a Hausa word finds nothing in an English translation).
 */
export function suggestedSearches(translationId: number): { label: string; term: string }[] {
  const language = currentLanguage();
  const searched = language === 'ar' ? 'ar' : readerTranslationLanguage(translationId);
  return [
    ...TOPICS.map((key) => ({ label: t(`searchScreen.${key}`), term: formatMessage(searched, `searchScreen.${key}`) })),
    ...AYAT.map((key) => ({ label: key, term: key })),
  ];
}
