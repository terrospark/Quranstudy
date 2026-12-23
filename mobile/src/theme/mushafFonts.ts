import { arabicFace, mushafFace } from '../features/reader/script';
import type { Script } from '../features/reader/readerSettings';
import { fonts } from './fonts';

export type FontName = keyof typeof fonts;

/** Drawn by the paged Mushaf whatever the settings: interface text, ayah markers, surah names, the page's header. */
const ALWAYS: readonly FontName[] = [
  'InstrumentSans-Regular',
  'InstrumentSans-Medium',
  'InstrumentSans-SemiBold',
  'InstrumentSans-Bold',
  'BricolageGrotesque-Bold',
  'UthmanicHafs',
  'SurahNames',
  'NotoKufiArabic-SemiBold',
];

/**
 * Every bundled face the paged Mushaf can draw, the ribbon over a tapped ayah included. The page
 * must not open before these are in: Quran text never shows in a stand-in face.
 */
export function mushafFonts(script: Script, print?: string): FontName[] {
  const scripts: Script[] = print === 'indopak16' ? [script, 'indopak'] : [script];
  const faces = scripts.flatMap((s) => [mushafFace(s).family, arabicFace(s).family] as FontName[]);
  return [...new Set([...ALWAYS, ...faces])];
}

/** The Mushaf print a web address opens straight into, or null when it opens another screen. */
export function readerLink(pathname: string, search: string): { print?: string } | null {
  if (!/^\/reader\/\d+\/?$/.test(pathname)) return null;
  return { print: new URLSearchParams(search).get('print') ?? undefined };
}
