// Type tokens. A family string is the key in the font map (src/theme/fonts.ts).
export const MAX_FONT_SCALE = 2;

export const type = Object.freeze({
  display: 'ReemKufi-SemiBold',
  ui: 'Figtree-Regular',
  uiMedium: 'Figtree-Medium',
  uiSemiBold: 'Figtree-SemiBold',
  reading: 'CrimsonPro-Regular',
  readingBold: 'CrimsonPro-SemiBold',
  // Backward compatibility aliases:
  inter: 'Figtree-Regular',
  interMedium: 'Figtree-Medium',
  interSemiBold: 'Figtree-SemiBold',
});

export type TypeTokens = typeof type;
export type AccessibleTypeTokens = Readonly<Record<keyof TypeTokens, string>>;

/** Map system Bold Text to the next available bundled weight without changing Arabic faces. */
const boldType: AccessibleTypeTokens = Object.freeze({
  ...type,
  display: 'ReemKufi-SemiBold',
  ui: 'Figtree-Medium',
  uiMedium: 'Figtree-SemiBold',
  uiSemiBold: 'Figtree-SemiBold',
  reading: 'CrimsonPro-SemiBold',
  readingBold: 'CrimsonPro-SemiBold',
  inter: 'Figtree-Medium',
  interMedium: 'Figtree-SemiBold',
  interSemiBold: 'Figtree-SemiBold',
});

export function typeForAccessibility(boldText: boolean): AccessibleTypeTokens {
  return boldText ? boldType : type;
}

const boldFamilies: Readonly<Record<string, string>> = Object.freeze({
  'Figtree-Regular': boldType.ui,
  'Figtree-Medium': boldType.uiMedium,
  'Figtree-SemiBold': boldType.uiSemiBold,
  'CrimsonPro-Regular': boldType.reading,
  'CrimsonPro-SemiBold': boldType.readingBold,
  'ReemKufi-Regular': 'ReemKufi-SemiBold',
  'ReemKufi-SemiBold': 'ReemKufi-SemiBold',
  ReemKufi: 'ReemKufi-SemiBold',
});

export function fontFamilyForAccessibility(fontFamily: string | undefined, boldText: boolean): string | undefined {
  return boldText && fontFamily ? boldFamilies[fontFamily] ?? fontFamily : fontFamily;
}

// Point sizes per spec: 40 / 28 / 22 / 17 / 15 / 13
export const scale = Object.freeze({
  display: 40,
  title: 40,
  headline: 28,
  heading: 22,
  body: 17,
  small: 15,
  caption: 13,
});
