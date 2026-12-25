import { Appearance } from 'react-native';
import { palette, type Jariya } from '../../theme/palettes';
import { useThemeSettings } from '../../theme/settings';
import { useJariya } from '../../theme/theme';
import { t } from '../../i18n/store';
import { pageText } from './text/page';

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
  /** Set on the "Match app" paper only: its chrome takes the app's button colours, not the base paper's. */
  matchesApp?: boolean;
}

export const MUSHAF_STYLES: Record<MushafStyleId, MushafStyle> = {
  green: {
    id: 'green',
    get name() {
      return t('mushafPaper.green.name');
    },
    get description() {
      return t('mushafPaper.green.description');
    },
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
    get name() {
      return t('mushafPaper.cyan.name');
    },
    get description() {
      return t('mushafPaper.cyan.description');
    },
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
    get name() {
      return t('mushafPaper.warm.name');
    },
    get description() {
      return t('mushafPaper.warm.description');
    },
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
    get name() {
      return t('mushafPaper.night.name');
    },
    get description() {
      return t('mushafPaper.night.description');
    },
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

/** "Match app": the page takes the app theme's own colours instead of one of the four printed papers. */
export const MATCH_APP_PAPER = 'auto';
export type MushafPaperId = MushafStyleId | typeof MATCH_APP_PAPER;
/** Every paper the reader can choose, in the order the picker shows them. */
export const MUSHAF_PAPER_IDS: readonly MushafPaperId[] = [MATCH_APP_PAPER, ...MUSHAF_STYLE_IDS];

/** The app theme colours "Match app" is drawn from: `useJariya()` or `palette()` both fit. */
export type MatchAppTokens = Pick<Jariya, 'dark' | 'bg' | 'card' | 'cardBorder' | 'tintFill' | 'ink' | 'muted' | 'accent' | 'gold' | 'buttonFill' | 'buttonInk'>;

/**
 * The "Match app" paper: every colour of the page and its frame comes from the theme. Only `id` is
 * the nearest printed paper's (Madinah Green by day, Madinah Night in the dark), so chrome keyed by
 * style id keeps working.
 */
export function matchAppStyle(theme: MatchAppTokens): MushafStyle {
  const base = theme.dark ? MUSHAF_STYLES.night : MUSHAF_STYLES.green;
  return {
    ...base,
    name: pageText.matchApp,
    description: pageText.matchAppDescription,
    isDark: theme.dark,
    page: theme.bg,
    ink: theme.ink,
    muted: theme.muted,
    rule: theme.accent,
    bannerFrame: theme.accent,
    bannerGold: theme.gold,
    bannerBand: theme.tintFill,
    bannerAccent: theme.accent,
    bannerCartouche: theme.card,
    bannerNameInk: theme.ink,
    highlight: theme.tintFill,
    pill: theme.card,
    pillBorder: theme.cardBorder,
    medallion: theme.accent,
    medallionInk: theme.ink,
    play: theme.buttonFill,
    playInk: theme.buttonInk,
    matchesApp: true,
  };
}

/** The app theme as saved, read outside React for callers that cannot use a hook. */
function savedTheme(): MatchAppTokens {
  const { family, appearance, colour, trim } = useThemeSettings.getState();
  const dark = appearance === 'system' ? Appearance.getColorScheme() !== 'light' : appearance === 'dark';
  return palette(family, dark, false, colour, trim);
}

export function getMushafStyle(id: MushafPaperId | undefined): MushafStyle {
  if (id === MATCH_APP_PAPER) return matchAppStyle(savedTheme());
  return MUSHAF_STYLES[id ?? 'green'] ?? MUSHAF_STYLES.green;
}

/**
 * The saved-settings check asks whether a paper is a key of MUSHAF_STYLES, so "Match app" is one:
 * hidden from Object.keys (the share card lists the four printed papers) and resolved on read.
 */
Object.defineProperty(MUSHAF_STYLES, MATCH_APP_PAPER, { enumerable: false, get: () => matchAppStyle(savedTheme()) });

/**
 * A paper, live: "Match app" follows the theme as it changes (and the Customise preview), which
 * `getMushafStyle` alone cannot, since it reads the saved theme once. Pass the saved
 * `mushafStyle`; the store types only the four printed papers, hence the wide parameter.
 */
export function useMushafStyle(id: MushafPaperId | undefined): MushafStyle {
  const theme = useJariya();
  return id === MATCH_APP_PAPER ? matchAppStyle(theme) : getMushafStyle(id);
}
