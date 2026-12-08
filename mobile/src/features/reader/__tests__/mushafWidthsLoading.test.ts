/**
 * In the app the width tables are read from disk asynchronously (widthTableSource.ts). Until one
 * arrives, widths are approximated; when it lands, subscribers are told so pages are refitted.
 */
let mockResolve: (table: Record<string, number>) => void = () => undefined;
const mockRead = jest.fn((_family: string) => new Promise<Record<string, number>>((resolve) => { mockResolve = resolve; }));

jest.mock('../widthTableSource', () => ({
  hasWidthTable: (family: string) => family === 'UthmanicHafs',
  readWidthTable: (family: string) => mockRead(family),
  readWidthTableSync: () => undefined,
}));

import { MUSHAF_MEASURE_SIZE } from '../mushafLayout';
import { getWidthCalibrationVersion, mushafWidth, preloadMushafWidths, subscribeWidthCalibration } from '../mushafWidths';

it('approximates until the table is read, then uses it and tells subscribers', async () => {
  const listener = jest.fn();
  const unsubscribe = subscribeWidthCalibration(listener);
  const before = getWidthCalibrationVersion();

  expect(mushafWidth('UthmanicHafs', 'ab')).toBe(2 * MUSHAF_MEASURE_SIZE * 0.55);
  preloadMushafWidths('UthmanicHafs');
  expect(mockRead).toHaveBeenCalledTimes(1); // one read, however many draws ask

  mockResolve({ ab: 42 });
  await Promise.resolve();
  await Promise.resolve();

  expect(mushafWidth('UthmanicHafs', 'ab')).toBe(42);
  expect(listener).toHaveBeenCalled();
  expect(getWidthCalibrationVersion()).toBeGreaterThan(before);
  unsubscribe();
});

it('never reads a face that has no table', () => {
  mockRead.mockClear();
  preloadMushafWidths('AmiriQuran');
  expect(mushafWidth('AmiriQuran', 'abc')).toBe(3 * MUSHAF_MEASURE_SIZE * 0.55);
  expect(mockRead).not.toHaveBeenCalled();
});
