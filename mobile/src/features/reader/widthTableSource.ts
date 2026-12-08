/* eslint-disable @typescript-eslint/no-require-imports */
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';

export type WidthTable = Record<string, number>;

/**
 * The baked width tables, as assets. Each is about 1 MB of JSON, so they are kept out of the
 * JavaScript bundle (see metro.config.js) and read from disk the first time a face needs one.
 */
const ASSETS: Record<string, number> = {
  UthmanicHafs: require('../../../assets/data/mushaf-widths-uthmanichafs.widths'),
  ScheherazadeNew: require('../../../assets/data/mushaf-widths-scheherazadenew.widths'),
  NotoNastaliqUrdu: require('../../../assets/data/mushaf-widths-notonastaliqurdu.widths'),
};

export const hasWidthTable = (family: string): boolean => family in ASSETS;

/** Reads and parses `family`'s table. Rejects if the asset can't be read. */
export async function readWidthTable(family: string): Promise<WidthTable> {
  const asset = Asset.fromModule(ASSETS[family]);
  await asset.downloadAsync();
  const uri = asset.localUri ?? asset.uri;
  return JSON.parse(await new File(uri).text()) as WidthTable;
}

/**
 * The app has no synchronous way to read an asset, so this is always undefined there. Jest replaces
 * this module (jest.setup.ts) with one that reads the files straight away, so layout tests see the
 * real widths.
 */
export function readWidthTableSync(_family: string): WidthTable | undefined {
  return undefined;
}
