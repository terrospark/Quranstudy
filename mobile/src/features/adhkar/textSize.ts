/**
 * The size of the words on a dhikr page, the Learner's choice (kept on the device, `useAdhkar`).
 * The Arabic takes the size below; the meaning and transliteration (and the Quran panel) are scaled
 * in step, so the page keeps its proportions at every size.
 */
export const TEXT_SIZES = ['small', 'medium', 'large'] as const;
export type DhikrTextSize = (typeof TEXT_SIZES)[number];

export const DEFAULT_TEXT_SIZE: DhikrTextSize = 'medium';

/** The du'a's Arabic, in points: 'medium' is the size the page has always had. */
export const ARABIC_SIZES: Record<DhikrTextSize, number> = { small: 22, medium: 26, large: 32 };

export function isTextSize(v: unknown): v is DhikrTextSize {
  return typeof v === 'string' && (TEXT_SIZES as readonly string[]).includes(v);
}

/** The size against the default: 22/26, 1, 32/26. Everything but the du'a's Arabic is multiplied by it. */
export function textScale(size: DhikrTextSize): number {
  return ARABIC_SIZES[size] / ARABIC_SIZES.medium;
}

/** The next size, small → medium → large → small. */
export function nextTextSize(size: DhikrTextSize): DhikrTextSize {
  return TEXT_SIZES[(TEXT_SIZES.indexOf(size) + 1) % TEXT_SIZES.length]!;
}
