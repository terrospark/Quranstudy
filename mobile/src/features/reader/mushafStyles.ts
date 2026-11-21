/**
 * Mushaf colour schemes, modelled on the KFGQPC Madinah print and refined for mobile reading
 * (including a low-glare parchment edition and an anti-halation dark night edition).
 *
 * Each scheme is self-contained: paper, ink, ornaments, ayah medallions, spine tint and
 * floating controls are balanced together so every theme reads effortlessly day or night.
 */
export type MushafStyleId = 'green' | 'cyan' | 'warm' | 'night';

export interface MushafStyle {
  id: MushafStyleId;
  name: string;
  description: string;
  /** True for dark-paper schemes (drives status bar and glass contrast). */
  isDark: boolean;
  /** Paper surface. */
  page: string;
  /** Arabic text and chrome labels. */
  ink: string;
  /** Muted secondary labels (Juz/Hizb, reciter subtitle, skeleton shimmer). */
  muted: string;
  /** Faint hairlines and the foot rule. */
  rule: string;
  /** Tactile inner book-spine shadow tint at the binding edge. */
  spine: string;
  /** Surah banner: frame, band fill, flower/curl accent, secondary gold/filigree, cartouche fill & ink. */
  bannerFrame: string;
  bannerBand: string;
  bannerAccent: string;
  bannerGold?: string;
  bannerCartouche: string;
  bannerNameInk: string;
  /** Ayah medallion ring + numeral. */
  medallion: string;
  medallionInk: string;
  /** Recitation highlight band. */
  highlight: string;
  /** Audio pill surface + play button. */
  pill: string;
  pillBorder: string;
  play: string;
  playInk: string;
}

export const MUSHAF_STYLES: Record<MushafStyleId, MushafStyle> = {
  green: {
    id: 'green',
    name: 'Madinah Green',
    description: 'Ivory paper with classic Madinah green surah banners and medallions.',
    isDark: false,
    page: '#FAF7F0',
    ink: '#111315',
    muted: '#524F48',
    rule: '#0B7A5B',
    spine: 'rgba(20, 20, 16, 0.055)',
    bannerFrame: '#0B7A5B',
    bannerBand: '#EBF5F0',
    bannerAccent: '#0B7A5B',
    bannerGold: '#C59B27',
    bannerCartouche: '#FFFFFF',
    bannerNameInk: '#0D261E',
    medallion: '#0E8F6B',
    medallionInk: '#0B0B0B',
    highlight: '#EAD5B7',
    pill: 'rgba(255, 255, 255, 0.96)',
    pillBorder: '#DDD8CE',
    play: '#0B7A5B',
    playInk: '#FFFFFF',
  },
  cyan: {
    id: 'cyan',
    name: 'Cyan & Rose',
    description: 'Madinah floral edition with cyan arabesque banners and rose medallions.',
    isDark: false,
    page: '#FAF8F4',
    ink: '#111315',
    muted: '#524F54',
    rule: '#196B88',
    spine: 'rgba(20, 24, 28, 0.055)',
    bannerFrame: '#196B88',
    bannerBand: '#D8F1FB',
    bannerAccent: '#D93D75',
    bannerGold: '#196B88',
    bannerCartouche: '#FFFFFF',
    bannerNameInk: '#0F2530',
    medallion: '#D93D75',
    medallionInk: '#0B0B0B',
    highlight: '#F4C6D8',
    pill: 'rgba(255, 255, 255, 0.96)',
    pillBorder: '#DCD9D4',
    play: '#196B88',
    playInk: '#FFFFFF',
  },
  warm: {
    id: 'warm',
    name: 'Warm Parchment',
    description: 'Soft cream parchment with sepia ink and gold-olive ornaments for long sessions.',
    isDark: false,
    page: '#F4ECD8',
    ink: '#1A140E',
    muted: '#5C4F3D',
    rule: '#8B6926',
    spine: 'rgba(54, 38, 16, 0.07)',
    bannerFrame: '#8B6926',
    bannerBand: '#ECE0C3',
    bannerAccent: '#8B6926',
    bannerGold: '#B58932',
    bannerCartouche: '#FAF4E4',
    bannerNameInk: '#241B0E',
    medallion: '#8B6926',
    medallionInk: '#1A140E',
    highlight: '#E2CCA0',
    pill: 'rgba(250, 244, 228, 0.96)',
    pillBorder: '#D8CAA8',
    play: '#6E521C',
    playInk: '#FAF4E4',
  },
  night: {
    id: 'night',
    name: 'Madinah Night',
    description: 'Charcoal paper with glare-free high-contrast ivory ink (14:1 contrast) and gold medallions.',
    isDark: true,
    page: '#15171A',
    ink: '#EDE9E1',
    muted: '#9E998F',
    rule: '#8E7748',
    spine: 'rgba(0, 0, 0, 0.36)',
    bannerFrame: '#B89A5B',
    bannerBand: '#1E2126',
    bannerAccent: '#D7B56D',
    bannerGold: '#9E8248',
    bannerCartouche: '#15171A',
    bannerNameInk: '#F0ECE4',
    medallion: '#D7B56D',
    medallionInk: '#F0ECE4',
    highlight: '#352D20',
    pill: 'rgba(28, 31, 37, 0.96)',
    pillBorder: '#2E333D',
    play: '#D7B56D',
    playInk: '#15171A',
  },
};

export const MUSHAF_STYLE_IDS = Object.keys(MUSHAF_STYLES) as MushafStyleId[];

export function getMushafStyle(id: MushafStyleId | undefined): MushafStyle {
  return MUSHAF_STYLES[id ?? 'green'] ?? MUSHAF_STYLES.green;
}
