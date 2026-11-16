export interface ReaderTranslation {
  id: number;
  name: string;
  language: 'en' | 'ur';
}

export const READER_TRANSLATIONS: readonly ReaderTranslation[] = [
  { id: 20, name: 'Saheeh International', language: 'en' },
  { id: 85, name: 'M.A.S. Abdel Haleem', language: 'en' },
  { id: 84, name: 'T. Usmani', language: 'en' },
  { id: 19, name: 'M. Pickthall', language: 'en' },
  { id: 22, name: 'A. Yusuf Ali', language: 'en' },
  { id: 203, name: 'Al-Hilali & Khan', language: 'en' },
  { id: 234, name: 'Fatah Muhammad Jalandhari', language: 'ur' },
  { id: 54, name: 'Maulana Muhammad Junagarhi', language: 'ur' },
  { id: 97, name: 'Tafheem e Qur’an (Maududi)', language: 'ur' },
];

export function readerTranslationLanguage(id: number): ReaderTranslation['language'] {
  return READER_TRANSLATIONS.find((translation) => translation.id === id)?.language ?? 'en';
}
