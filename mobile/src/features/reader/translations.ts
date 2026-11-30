export interface ReaderTranslation {
  id: number;
  name: string;
  language: 'en' | 'ha';
}

export const READER_TRANSLATIONS: readonly ReaderTranslation[] = [
  { id: 20, name: 'Saheeh International', language: 'en' },
  { id: 85, name: 'M.A.S. Abdel Haleem', language: 'en' },
  { id: 84, name: 'T. Usmani', language: 'en' },
  { id: 19, name: 'M. Pickthall', language: 'en' },
  { id: 22, name: 'A. Yusuf Ali', language: 'en' },
  { id: 203, name: 'Al-Hilali & Khan', language: 'en' },
  { id: 115, name: 'Abubakar Mahmood Jummi', language: 'ha' },
];

export function readerTranslationLanguage(id: number): ReaderTranslation['language'] {
  return READER_TRANSLATIONS.find((translation) => translation.id === id)?.language ?? 'en';
}
