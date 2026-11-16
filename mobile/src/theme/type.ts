// Sand type tokens. A family string is the key in the font map (src/theme/fonts.ts).
export const MAX_FONT_SCALE = 2;

export const type = Object.freeze({
  display: 'Fraunces-SemiBold',
  inter: 'Inter-Regular',
  interMedium: 'Inter-Medium',
  interSemiBold: 'Inter-SemiBold',
  ui: 'Figtree-Regular',
  uiMedium: 'Figtree-Medium',
  uiSemiBold: 'Figtree-SemiBold',
  reading: 'CrimsonPro-Regular',
  readingBold: 'CrimsonPro-SemiBold',
});

export type TypeTokens = typeof type;
export type AccessibleTypeTokens = Readonly<Record<keyof TypeTokens, string>>;

/** Map system Bold Text to the next available bundled weight without changing Arabic faces. */
const boldType: AccessibleTypeTokens = Object.freeze({
  ...type,
  inter: 'Inter-Medium',
  interMedium: 'Inter-SemiBold',
  interSemiBold: 'Inter-SemiBold',
  ui: 'Figtree-Medium',
  uiMedium: 'Figtree-SemiBold',
  uiSemiBold: 'Figtree-SemiBold',
  reading: 'CrimsonPro-SemiBold',
  readingBold: 'CrimsonPro-SemiBold',
});

export function typeForAccessibility(boldText: boolean): AccessibleTypeTokens {
  return boldText ? boldType : type;
}

const boldFamilies: Readonly<Record<string, string>> = Object.freeze({
  'Inter-Regular': boldType.inter,
  'Inter-Medium': boldType.interMedium,
  'Inter-SemiBold': boldType.interSemiBold,
  'Figtree-Regular': boldType.ui,
  'Figtree-Medium': boldType.uiMedium,
  'Figtree-SemiBold': boldType.uiSemiBold,
  'CrimsonPro-Regular': boldType.reading,
  'CrimsonPro-SemiBold': boldType.readingBold,
});

export function fontFamilyForAccessibility(fontFamily: string | undefined, boldText: boolean): string | undefined {
  return boldText && fontFamily ? boldFamilies[fontFamily] ?? fontFamily : fontFamily;
}

// Point sizes.
export const scale = Object.freeze({ title: 32, heading: 22, body: 17, small: 14, caption: 12 });
