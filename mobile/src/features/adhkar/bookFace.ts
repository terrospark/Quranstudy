/**
 * The Arabic faces of Ḥiṣn al-Muslim. Neither is ever used for Quran: the ayat the book quotes are drawn
 * from the Mushaf, and these two are plainly different from it (ADR 0023).
 */

/** The book's title: Reem Kufi Bold, a sharp, carved Kufi. Only for the title: it lacks some of the book's signs. */
export const BOOK_TITLE = 'ReemKufi-Bold';

/** Its own line is 1.5 of its size and every stroke of the title sits inside it; iOS needs at least that. */
export const BOOK_TITLE_LINE = 1.6;
export const bookTitleLine = (fontSize: number) => Math.ceil(fontSize * BOOK_TITLE_LINE);

/** The adhkar and the chapter names: Noto Naskh Arabic Medium, a crisp book naskh with open letters. */
export const BOOK_TEXT = 'NotoNaskhArabic-Medium';

/**
 * Its own line is 1.703 of its size (up 1.069, down 0.634). Measured over every word of the book, marks
 * reach 1.15 up, 0.08 past that box: 2.1 leaves 0.198 spare on each side, so no mark is cut and the
 * vowelled lines stay apart.
 */
export const BOOK_TEXT_LINE = 2.1;
export const bookTextLine = (fontSize: number) => Math.ceil(fontSize * BOOK_TEXT_LINE);
