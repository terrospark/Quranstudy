/**
 * The Arabic of the lessons: Scheherazade New, a traditional naskh hand drawn for teaching, with clear
 * vowel marks. It runs smaller than a Latin face at the same size, so its sizes are set larger.
 */
export const AR = 'ScheherazadeNew';

/**
 * How tall each face's own line is, as a multiple of its size. iOS centres a font in a line only when
 * the line is at least this tall; in a shorter line it gives up and the top of the letters is cut off.
 */
export const NATURAL_LINE = { ScheherazadeNew: 2.04, 'NotoKufiArabic-Regular': 1.9 } as const;

/** The mark pill's face: upright Kufi, whose short carrier line sits mid-height. */
export const AR_MARK = 'NotoKufiArabic-Regular';

/**
 * Line height for the lesson face, as a multiple of its size. The face's own line is 2.04 and its
 * tallest marks reach 0.07 above that box and its lowest 0.11 below, so the line is given 0.155 spare
 * on each side: every mark is drawn inside the line, whatever sits above or below it.
 */
export const AR_LINE = 2.35;
export const arLine = (fontSize: number) => Math.ceil(fontSize * AR_LINE);
