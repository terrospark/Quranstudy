/**
 * Quran text is always laid out right to left, whatever the interface language.
 *
 * The app lays Arabic words out with `flexDirection: 'row-reverse'` and aligns
 * Arabic text with `textAlign: 'right'`. When the interface itself is
 * right-to-left (Arabic), React Native flips both, so the words would run in the
 * wrong order and the text would hug the left edge. Pinning the layout direction
 * to left-to-right on the same style keeps them where they were written to be.
 * In a left-to-right interface this changes nothing.
 *
 * Spread it into the style that has `row-reverse`, `textAlign: 'right'`, or
 * physical left/right offsets that must not mirror:
 *   words: { ...quranLtr, flexDirection: 'row-reverse', flexWrap: 'wrap' }
 */
export const quranLtr = { direction: 'ltr' } as const;
