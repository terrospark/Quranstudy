// Type tokens. Values are logical names: resolveFont turns UI ones into the system font, the rest are keys in the font map (src/theme/fonts.ts).
export const MAX_FONT_SCALE = 2;

export const type = Object.freeze({
  display: 'Fraunces-SemiBold',
  inter: 'Inter-Regular',
  interMedium: 'Inter-Medium',
  interSemiBold: 'Inter-SemiBold',
  ui: 'Inter-Regular',
  uiMedium: 'Inter-Medium',
  uiSemiBold: 'Inter-SemiBold',
  reading: 'CrimsonPro-Regular',
  readingBold: 'CrimsonPro-SemiBold',
});

export type TypeTokens = typeof type;
export type AccessibleTypeTokens = Readonly<Record<keyof TypeTokens, string>>;

/** System Bold Text swaps the reading serif to its bundled bold. UI tokens stay logical names; resolveFont steps their weight. */
const boldType: AccessibleTypeTokens = Object.freeze({
  ...type,
  reading: 'CrimsonPro-SemiBold',
  readingBold: 'CrimsonPro-SemiBold',
});

export function typeForAccessibility(boldText: boolean): AccessibleTypeTokens {
  return boldText ? boldType : type;
}

const boldFamilies: Readonly<Record<string, string>> = Object.freeze({
  'CrimsonPro-Regular': boldType.reading,
  'CrimsonPro-SemiBold': boldType.readingBold,
});

export function fontFamilyForAccessibility(fontFamily: string | undefined, boldText: boolean): string | undefined {
  return boldText && fontFamily ? boldFamilies[fontFamily] ?? fontFamily : fontFamily;
}

export type FontWeight = '400' | '500' | '600' | '700';
export type ResolvedFont = { fontFamily?: string; fontWeight?: FontWeight };

/** Logical families the system font draws. Fraunces and Sora were heading faces; headings are sans now. */
const systemWeights: Readonly<Record<string, FontWeight>> = Object.freeze({
  'Inter-Regular': '400',
  'Inter-Medium': '500',
  'Inter-SemiBold': '600',
  'Fraunces-SemiBold': '600',
  'Sora-SemiBold': '600',
});
const bolder: Readonly<Record<FontWeight, FontWeight>> = Object.freeze({ '400': '500', '500': '600', '600': '700', '700': '700' });

/** A logical family (a `type` token value) as what the platform should draw. No fontFamily means the system font. */
/** The reading serif's weights, for when the system font stands in for it. */
const serifWeights: Readonly<Record<string, FontWeight>> = Object.freeze({ 'CrimsonPro-Regular': '400', 'CrimsonPro-SemiBold': '600' });

// Crimson Pro covers Latin, Latin Extended-A, Vietnamese and common punctuation
// (ranges read from the file with `fc-query --format='%{charset}'`). It has no Hausa hooked letters, Arabic or Cyrillic.
const SERIF_GAP = /[^\s\u0020-\u017e\u1ea0-\u1ef9\u2010-\u2026\u2030-\u203a\u2122]/u;

/** True when the reading serif has every character of `text`. */
export function serifCanDraw(text: string): boolean {
  return !SERIF_GAP.test(text);
}

/**
 * Logical family to what the platform draws. Pass `text` for serif text that is not a fixed English
 * string: text the serif cannot draw goes to the system font whole, so no letter falls back alone.
 */
export function resolveFont(family: string | undefined, boldText: boolean, text?: string): ResolvedFont {
  if (!family) return {};
  const weight = systemWeights[family] ?? (text !== undefined && !serifCanDraw(text) ? serifWeights[family] : undefined);
  if (weight) return { fontWeight: boldText ? bolder[weight] : weight };
  return { fontFamily: fontFamilyForAccessibility(family, boldText) };
}

// Point sizes.
export const scale = Object.freeze({ title: 28, heading: 20, subheading: 17, body: 17, small: 14, caption: 12 });
