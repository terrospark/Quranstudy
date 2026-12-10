/* eslint-disable @typescript-eslint/no-require-imports */
import { Asset } from 'expo-asset';

export type WidthTable = Record<string, number>;

/**
 * Browser copy of widthTableSource.ts: the same baked tables, fetched from the site instead of read
 * with expo-file-system (which has no web implementation). The tables are our own layout data, not
 * Quran text.
 */
const ASSETS: Record<string, number> = {
  UthmanicHafs: require('../../../assets/data/mushaf-widths-uthmanichafs.widths'),
  ScheherazadeNew: require('../../../assets/data/mushaf-widths-scheherazadenew.widths'),
  NotoNastaliqUrdu: require('../../../assets/data/mushaf-widths-notonastaliqurdu.widths'),
};

export const hasWidthTable = (family: string): boolean => family in ASSETS;

/** Fetches and parses `family`'s table. Rejects if the asset can't be fetched. */
export async function readWidthTable(family: string): Promise<WidthTable> {
  const { uri } = Asset.fromModule(ASSETS[family]);
  const res = await fetch(uri);
  if (!res.ok) throw new Error(`width table ${family}: HTTP ${res.status}`);
  return (await res.json()) as WidthTable;
}

export function readWidthTableSync(_family: string): WidthTable | undefined {
  return undefined;
}
