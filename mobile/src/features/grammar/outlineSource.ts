/* eslint-disable @typescript-eslint/no-require-imports */
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';

/** One glyph of a word: which outline, and where its origin sits. Font units, y down, baseline 0. */
export type Placed = [glyph: number, x: number, y: number];
export interface Outline {
  w: number;
  g: Placed[];
  /** Where in `g` the ending's mark is, the ة, and the letters of al-. */
  e?: number;
  t?: number;
  a?: number[];
}
export interface Outlines {
  font: string;
  em: number;
  glyphs: [d: string, left: number, top: number, right: number, bottom: number][];
  words: Record<string, Outline>;
}

/**
 * Reads the outlines of the taught words. They are an asset, as the Mushaf width tables are (see
 * metro.config.js), because three levels of them are too large for the JavaScript bundle.
 */
export async function readOutlines(): Promise<Outlines> {
  const asset = Asset.fromModule(require('../../../assets/data/taught-words.outlines') as number);
  if (Platform.OS === 'web') {
    const answer = await fetch(asset.uri);
    if (!answer.ok) throw new Error(`outlines: ${answer.status}`);
    return (await answer.json()) as Outlines;
  }
  await asset.downloadAsync();
  return JSON.parse(await new File(asset.localUri ?? asset.uri).text()) as Outlines;
}

/** Always undefined in the app, which cannot read an asset at once. Jest replaces this module (jest.setup.ts). */
export function readOutlinesSync(): Outlines | undefined {
  return undefined;
}
