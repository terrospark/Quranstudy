import names from './fixtures/surah-banner-name-widths.json';
import { estimateNameEm, glyphNameSize, textRoom } from '../SurahBanner';

const widths = names as unknown as [string, number][];
const base = (n: string) => n.replace(/[ً-ٰٟ]/g, '').length;

describe('surah banner name sizing', () => {
  it('covers all 114 surah names', () => expect(widths).toHaveLength(114));

  it('estimate is never below the measured UthmanicHafs width of any name', () => {
    for (const [name, em] of widths) expect(estimateNameEm(base(name))).toBeGreaterThanOrEqual(em);
  });

  it('every name fits the cartouche at the size the banner would choose, with 3% shaping drift', () => {
    for (const hasChevron of [false, true]) {
      for (const [name, em] of widths) {
        const size = Math.floor(textRoom(hasChevron) / estimateNameEm(base(name)));
        expect(em * size * 1.03).toBeLessThanOrEqual(textRoom(hasChevron));
      }
    }
  });
});

describe('the calligraphic surah name in the banner', () => {
  // Measured from assets/fonts/SurahNames.ttf: widest advance, ink band above the baseline, line box.
  const WIDEST_EM = 2.486;
  const LINE_BOX_EM = (951 + 72) / 1024;

  it('never needs a taller line than it is given, so no glyph is clipped top or bottom', () => {
    for (let height = 20; height <= 80; height++) {
      const { fontSize, lineHeight } = glyphNameSize(height);
      expect(lineHeight).toBeGreaterThanOrEqual(Math.ceil(fontSize * LINE_BOX_EM));
      expect(lineHeight).toBeLessThanOrEqual(Math.max(height, fontSize + 1));
    }
  });

  it('fits the widest of the 114 names inside the cartouche beside the chevron', () => {
    for (let height = 20; height <= 80; height++) {
      expect(glyphNameSize(height).fontSize * WIDEST_EM).toBeLessThanOrEqual(textRoom(true));
    }
  });
});
