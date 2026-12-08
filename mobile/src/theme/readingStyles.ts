import type { Jariya } from './palettes';

export const TAFSIR_READING_STYLES = ['classic', 'paper', 'easy', 'night', 'highContrast'] as const;
export type TafsirReadingStyle = (typeof TAFSIR_READING_STYLES)[number];

export interface ReadingStyleColors {
  background: string;
  text: string;
  heading: string;
  accent: string;
  ringTrack: string;
}

export function readingStyleColors(style: TafsirReadingStyle, j: Pick<Jariya, 'sheet' | 'ink' | 'accent' | 'ringTrack'>): ReadingStyleColors {
  switch (style) {
    case 'paper':
      return { background: '#F4ECD8', text: '#3B2F22', heading: '#3B2F22', accent: '#6A4B1E', ringTrack: '#D4C6A6' };
    case 'easy':
      return { background: j.sheet, text: j.ink, heading: j.ink, accent: j.accent, ringTrack: j.ringTrack };
    case 'night':
      return { background: '#15171A', text: '#D8D4CC', heading: '#D7B56D', accent: '#D7B56D', ringTrack: 'rgba(255,255,255,0.2)' };
    case 'highContrast':
      return { background: '#FFFFFF', text: '#000000', heading: '#000000', accent: '#000000', ringTrack: '#767676' };
    default:
      return { background: j.sheet, text: j.ink, heading: j.ink, accent: j.accent, ringTrack: j.ringTrack };
  }
}

export function readingStyleSwatchBackground(style: TafsirReadingStyle): string {
  if (style === 'paper') return '#F4ECD8';
  if (style === 'night') return '#15171A';
  if (style === 'highContrast') return '#FFFFFF';
  return '#F9F5EF';
}

export function readingStyleSwatchText(style: TafsirReadingStyle): string {
  if (style === 'paper') return '#3B2F22';
  if (style === 'night') return '#D8D4CC';
  if (style === 'highContrast') return '#000000';
  return '#48380F';
}

/**
 * Whether a reading style's page is dark, light, or follows the app (null).
 * The controls drawn over the page take the same side, so they always match it.
 */
export function readingStyleIsDark(style: TafsirReadingStyle): boolean | null {
  if (style === 'paper' || style === 'highContrast') return false;
  if (style === 'night') return true;
  return null;
}
