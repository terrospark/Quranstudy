import {
  calibrationAnchors,
  calibrateFamily,
  getWidthCalibrationVersion,
  mushafWidth,
  nativeScale,
} from '../mushafWidths';

describe('baked Mushaf word widths', () => {
  it('returns real advance widths for known strings at the measure size', () => {
    expect(mushafWidth('UthmanicHafs', 'بِسۡمِ')).toBe(105);
    expect(mushafWidth('UthmanicHafs', 'ٱللَّهِ')).toBeCloseTo(106.6, 1);
    // Arabic-Indic digits ligate into a single medallion — one width for 1, 12, 123.
    const one = mushafWidth('UthmanicHafs', '١');
    expect(mushafWidth('UthmanicHafs', '١٢')).toBe(one);
    expect(mushafWidth('UthmanicHafs', '١٢٣')).toBe(one);
  });

  it('uses a positive fallback for unknown strings so a page is never abandoned', () => {
    const width = mushafWidth('UthmanicHafs', 'a-string-that-is-not-in-the-table');
    expect(Number.isFinite(width)).toBe(true);
    expect(width).toBeGreaterThan(0);
  });

  it('exposes calibration anchors that all resolve in the table', () => {
    for (const family of ['UthmanicHafs', 'ScheherazadeNew', 'NotoNastaliqUrdu']) {
      const anchors = calibrationAnchors(family);
      expect(anchors.length).toBeGreaterThanOrEqual(3);
      anchors.forEach((text) => expect(mushafWidth(family, text)).toBeGreaterThan(0));
    }
  });

  it('applies a native-shaping scale only when most anchors agree', () => {
    const family = 'UthmanicHafs';
    const before = getWidthCalibrationVersion();
    // Too few samples — ignored.
    calibrateFamily(family, [{ text: '١', width: 100 }]);
    expect(nativeScale(family)).toBe(1);

    const anchors = calibrationAnchors(family);
    const raw = anchors.map((text) => ({ text, width: mushafWidth(family, text) }));
    calibrateFamily(family, raw.map((sample) => ({ text: sample.text, width: sample.width * 1.04 })));
    expect(nativeScale(family)).toBeCloseTo(1.04, 2);
    expect(getWidthCalibrationVersion()).toBeGreaterThan(before);

    // Reset so other suites are unaffected.
    calibrateFamily(family, raw);
    expect(nativeScale(family)).toBe(1);
  });
});
