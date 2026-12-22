// Type tokens. Values are logical names: resolveFont turns UI ones into Instrument Sans and Bricolage Grotesque in English and the
// system font in other languages; the rest are keys in the font map (src/theme/fonts.ts).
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

// The prototype's faces: Instrument Sans for interface text, Bricolage Grotesque Bold for headings.
// Characters every bundled weight of both has: Latin, Latin Extended-A, common punctuation, four arrows, a tick, and
// the letters Arabic names are written with (ḥ ṣ ṭ ḍ ẓ ʿ ʾ), which tools/fonts/add_letters.py adds to the files.
// No Hausa hooked letters and no Arabic. fontLetters.test.ts reads the files and fails if this promises too much.
const BRAND_GAP =
  /[^\s\u0020-\u007e\u00a0-\u00a3\u00a5\u00a7-\u00ab\u00ae-\u00b0\u00b4\u00b6-\u00b8\u00ba-\u00bb\u00bf-\u0107\u010a-\u0113\u0116-\u011b\u011e-\u0123\u0126-\u0127\u012a-\u012b\u012e-\u0133\u0136-\u0137\u0139-\u013e\u0141-\u0148\u014a-\u014d\u0150-\u015b\u015e-\u0161\u0164-\u0165\u016a-\u017e\u02bb-\u02bc\u02be-\u02bf\u1e0c-\u1e0d\u1e24-\u1e25\u1e62-\u1e63\u1e6c-\u1e6d\u1e92-\u1e93\u2010-\u2011\u2013-\u2014\u2018-\u201a\u201c-\u201e\u2022\u2026\u2030\u2039-\u203a\u20ac\u2122\u2190-\u2193\u2212\u2713]/u;

/** True when Instrument Sans and Bricolage Grotesque have every character of `text`. */
export function brandCanDraw(text: string): boolean {
  return !BRAND_GAP.test(text);
}

const HEADING_FAMILIES = new Set(['Fraunces-SemiBold', 'Sora-SemiBold']);
const sansFaces: Readonly<Record<FontWeight, string>> = Object.freeze({
  '400': 'InstrumentSans-Regular',
  '500': 'InstrumentSans-Medium',
  '600': 'InstrumentSans-SemiBold',
  '700': 'InstrumentSans-Bold',
});

/** A style's fontWeight as one of the four bundled weights. */
function nearestWeight(weight: string | number | undefined): FontWeight | undefined {
  if (weight === undefined) return undefined;
  const n = weight === 'bold' ? 700 : weight === 'normal' ? 400 : Number(weight);
  if (!Number.isFinite(n)) return undefined;
  return n >= 700 ? '700' : n >= 600 ? '600' : n >= 500 ? '500' : '400';
}

export type ResolveOptions = {
  /** The interface language. Only English uses the prototype's faces; every other language keeps the system font. */
  language?: string;
  /** The caller's own fontWeight, which picks the face in English. */
  weight?: string | number;
};

/**
 * Logical family to what the platform draws. Pass `text` unless it is a fixed English string: text
 * the bundled face cannot draw goes to the system font whole, so no letter falls back alone.
 * In English a face carries its weight and no fontWeight is returned, so Android draws no fake bold.
 */
export function resolveFont(family: string | undefined, boldText: boolean, text?: string, options: ResolveOptions = {}): ResolvedFont {
  if (!family) return {};
  const ui = systemWeights[family];
  if (ui && options.language === 'en' && (text === undefined || brandCanDraw(text))) {
    if (HEADING_FAMILIES.has(family)) return { fontFamily: 'BricolageGrotesque-Bold' };
    const weight = nearestWeight(options.weight) ?? ui;
    return { fontFamily: sansFaces[boldText ? bolder[weight] : weight] };
  }
  const weight = ui ?? (text !== undefined && !serifCanDraw(text) ? serifWeights[family] : undefined);
  if (weight) return { fontWeight: boldText ? bolder[weight] : weight };
  return { fontFamily: fontFamilyForAccessibility(family, boldText) };
}

// Point sizes.
export const scale = Object.freeze({ title: 28, heading: 20, subheading: 17, body: 17, small: 14, caption: 12 });

/**
 * Figures that change or line up (times, counts, ayah keys, degrees, page/juz numbers): every digit
 * the same width, so a ticking number never shifts sideways. Big standalone reward numbers keep the
 * display face's proportional figures. SwiftUI's twin is `monospacedDigit()`.
 */
export const numeric = Object.freeze({ fontVariant: ['tabular-nums'] as ('tabular-nums')[] });
